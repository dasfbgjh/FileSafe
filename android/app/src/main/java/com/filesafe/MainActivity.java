package com.filesafe;

import android.Manifest;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.Message;
import android.os.SystemClock;
import android.provider.DocumentsContract;
import android.provider.Settings;
import android.util.Log;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.UnsupportedEncodingException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public class MainActivity extends Activity {

    private static final String TAG = "FileSafe";
    private static final int REQ_NOTIFICATIONS = 100;
    private static final int REQ_STORAGE = 101;
    private static final int REQ_PICK_DIR = 102;
    private static final int REQ_PICK_EXPORT_DIR = 103;
    private static final int MAX_WAIT_ATTEMPTS = 40;
    private static final long WAIT_INTERVAL_MS = 50;
    private static final long EXIT_BACK_INTERVAL_MS = 2000;
    private static final int SHIM_CONNECT_TIMEOUT_MS = 8000;
    private static final int SHIM_READ_TIMEOUT_MS = 15000;
    private static final long SHIM_MAX_HTML_BYTES = 8L * 1024 * 1024;
    private static final String JS_BRIDGE_NAME = "FileSafeChannel";
    private static final String WEB_STORAGE_PREFS = "filesafe_web_storage";
    private static final String WEB_STORAGE_SHIM = "web_storage_shim.js";
    private static final int BAR_COLOR_DARK = 0xFF101A2E;
    private static final int BAR_COLOR_LIGHT = 0xFFFFFFFF;

    private WebView mWebView;
    private View mPermissionPanel;
    private TextView mErrorView;
    private FrameLayout mRoot;
    private Handler mHandler;
    private boolean mFlowStarted = false;
    private boolean mDarkChrome = true;
    private long mLastBackTime = 0;
    private String mStorageShim = null;

    @Override
    protected void onCreate( Bundle savedInstanceState ) {
        super.onCreate( savedInstanceState );
        setContentView( R.layout.activity_main );

        mWebView = findViewById( R.id.web_view );
        mPermissionPanel = findViewById( R.id.permission_panel );
        mErrorView = findViewById( R.id.error_view );
        mRoot = findViewById( R.id.root );
        mHandler = new Handler( Looper.getMainLooper() );

        findViewById( R.id.permission_button ).setOnClickListener( v -> requestStoragePermission() );

        applyImmersiveChrome();
        applyThemeChrome( isSystemNightMode() );

        configureWebView();

        if ( hasStoragePermission() ) {
            startFlow();
        } else {
            showStorageHint();
            requestStoragePermission();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if ( !mFlowStarted && hasStoragePermission() ) {
            hideMessage();
            startFlow();
        }
    }

    private void configureWebView() {
        WebSettings settings = mWebView.getSettings();
        settings.setJavaScriptEnabled( true );
        settings.setDomStorageEnabled( true );
        settings.setDatabaseEnabled( true );
        settings.setMediaPlaybackRequiresUserGesture( false );
        settings.setAllowFileAccess( false );
        settings.setAllowContentAccess( true );
        settings.setSupportMultipleWindows( true );
        settings.setJavaScriptCanOpenWindowsAutomatically( false );

        mWebView.setWebChromeClient( new WebChromeClient() {
            @Override
            public boolean onCreateWindow( WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg ) {
                Log.w( TAG, "已阻止新窗口请求" );
                return false;
            }
        } );

        mWebView.setWebViewClient( new WebViewClient() {
            @Override
            public void onPageStarted( WebView view, String url, Bitmap favicon ) {
                super.onPageStarted( view, url, favicon );
                String shim = webStorageShim();
                if ( !shim.isEmpty() ) {
                    view.evaluateJavascript( shim, null );
                }
            }

            @Override
            public WebResourceResponse shouldInterceptRequest( WebView view, WebResourceRequest request ) {
                return storageShimResponse( request );
            }

            @Override
            public boolean shouldOverrideUrlLoading( WebView view, WebResourceRequest request ) {
                if ( request == null ) {
                    return true;
                }
                String url = request.getUrl() == null ? null : request.getUrl().toString();
                if ( isAppUrl( url ) ) {
                    return false;
                }
                Log.w( TAG, "已阻止外部导航: " + url );
                return true;
            }
        } );
        mWebView.addJavascriptInterface( new JsBridge(), JS_BRIDGE_NAME );

        mWebView.setDownloadListener( ( url, userAgent, contentDisposition, mimeType, contentLength ) -> {
            String fileName = resolveFileName( url, contentDisposition, mimeType );

            DownloadManager.Request request = new DownloadManager.Request( Uri.parse( url ) );
            request.addRequestHeader( "User-Agent", userAgent );
            request.setMimeType( mimeType );
            request.setNotificationVisibility(
                DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED );
            request.setDestinationInExternalPublicDir( Environment.DIRECTORY_DOWNLOADS, fileName );

            DownloadManager manager = (DownloadManager) getSystemService( Context.DOWNLOAD_SERVICE );
            manager.enqueue( request );

            Log.i( TAG, "下载任务已提交: " + fileName );
        } );
    }

    private boolean isAppUrl( String url ) {
        if ( url == null ) {
            return false;
        }
        Uri uri = Uri.parse( url );
        String scheme = uri.getScheme();
        if ( !"http".equalsIgnoreCase( scheme ) ) {
            return false;
        }
        String host = uri.getHost();
        if ( !FileSafeService.HOST.equals( host ) ) {
            return false;
        }
        int port = uri.getPort();
        return port > 0 && port == NativeBridge.getPort();
    }

    private String webStorageShim() {
        if ( mStorageShim != null ) {
            return mStorageShim;
        }
        StringBuilder builder = new StringBuilder();
        try ( BufferedReader reader = new BufferedReader( new InputStreamReader(
                getAssets().open( WEB_STORAGE_SHIM ), StandardCharsets.UTF_8 ) ) ) {
            String line;
            while ( ( line = reader.readLine() ) != null ) {
                builder.append( line ).append( '\n' );
            }
            mStorageShim = builder.toString();
        } catch ( IOException e ) {
            Log.w( TAG, "读取本地存储注入脚本失败", e );
            mStorageShim = "";
        }
        return mStorageShim;
    }

    private SharedPreferences webStoragePrefs() {
        return getSharedPreferences( WEB_STORAGE_PREFS, Context.MODE_PRIVATE );
    }

    private WebResourceResponse storageShimResponse( WebResourceRequest request ) {
        if ( request == null || request.getUrl() == null ) {
            return null;
        }
        if ( !"GET".equals( request.getMethod() ) ) {
            return null;
        }
        String url = request.getUrl().toString();
        if ( !isAppUrl( url ) ) {
            return null;
        }
        String path = request.getUrl().getPath();
        if ( path != null && path.startsWith( "/api/" ) && !isHtmlApiTarget( path, request.getUrl().getQuery() ) ) {
            return null;
        }

        Map<String, String> requestHeaders = request.getRequestHeaders();
        String accept = headerValue( requestHeaders, "Accept" );
        if ( accept == null || !accept.toLowerCase( Locale.ROOT ).contains( "text/html" ) ) {
            return null;
        }
        if ( headerValue( requestHeaders, "Range" ) != null ) {
            return null;
        }

        String shim = webStorageShim();
        if ( shim.isEmpty() ) {
            return null;
        }

        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL( url ).openConnection();
            connection.setConnectTimeout( SHIM_CONNECT_TIMEOUT_MS );
            connection.setReadTimeout( SHIM_READ_TIMEOUT_MS );
            connection.setInstanceFollowRedirects( true );
            if ( requestHeaders != null ) {
                for ( Map.Entry<String, String> header : requestHeaders.entrySet() ) {
                    String name = header.getKey();
                    if ( name == null ) {
                        continue;
                    }
                    String lower = name.toLowerCase( Locale.ROOT );
                    if ( "accept-encoding".equals( lower ) || "host".equals( lower )
                        || "connection".equals( lower ) || "content-length".equals( lower )
                        || "range".equals( lower ) ) {
                        continue;
                    }
                    connection.setRequestProperty( name, header.getValue() );
                }
            }
            connection.setRequestProperty( "Accept-Encoding", "identity" );

            int status = connection.getResponseCode();
            String contentType = connection.getContentType();
            if ( status < 200 || status >= 300 ) {
                return null;
            }
            if ( contentType == null
                || !contentType.toLowerCase( Locale.ROOT ).contains( "text/html" ) ) {
                return null;
            }
            long declaredLength = connection.getContentLengthLong();
            if ( declaredLength > SHIM_MAX_HTML_BYTES ) {
                Log.i( TAG, "页面过大，跳过本地存储注入: " + url );
                return null;
            }

            String html;
            try ( InputStream input = connection.getInputStream() ) {
                html = readStream( input );
            }
            html = injectStorageShim( html, shim );

            Map<String, String> responseHeaders = forwardedHeaders( connection );
            responseHeaders.put( "Content-Type", "text/html; charset=utf-8" );
            responseHeaders.put( "Cache-Control", "no-cache" );
            String reason = connection.getResponseMessage();
            return new WebResourceResponse( "text/html", "utf-8", status,
                                            reason == null || reason.isEmpty() ? "OK" : reason,
                                            responseHeaders,
                                            new ByteArrayInputStream(
                                                html.getBytes( StandardCharsets.UTF_8 ) ) );
        } catch ( IOException e ) {
            Log.w( TAG, "注入本地存储脚本失败: " + url, e );
            return null;
        } finally {
            if ( connection != null ) {
                connection.disconnect();
            }
        }
    }

    private static boolean isHtmlApiTarget( String path, String query ) {
        if ( path == null || !path.toLowerCase( Locale.ROOT ).endsWith( ".html" ) ) {
            return false;
        }
        if ( query == null || query.isEmpty() ) {
            return true;
        }
        for ( String part : query.split( "&" ) ) {
            if ( "download=1".equals( part ) ) {
                return false;
            }
        }
        return true;
    }

    private static Map<String, String> forwardedHeaders( HttpURLConnection connection ) {
        Map<String, String> headers = new HashMap<>();
        Map<String, List<String>> upstream = connection.getHeaderFields();
        if ( upstream == null ) {
            return headers;
        }
        for ( Map.Entry<String, List<String>> entry : upstream.entrySet() ) {
            String name = entry.getKey();
            List<String> values = entry.getValue();
            if ( name == null || values == null || values.isEmpty() ) {
                continue;
            }
            String lower = name.toLowerCase( Locale.ROOT );
            if ( "content-length".equals( lower ) || "content-encoding".equals( lower )
                || "transfer-encoding".equals( lower ) || "connection".equals( lower )
                || "keep-alive".equals( lower ) || "accept-ranges".equals( lower ) ) {
                continue;
            }
            headers.put( name, values.get( 0 ) );
        }
        return headers;
    }

    private static String headerValue( Map<String, String> headers, String name ) {
        if ( headers == null || name == null ) {
            return null;
        }
        for ( Map.Entry<String, String> entry : headers.entrySet() ) {
            if ( entry.getKey() != null && name.equalsIgnoreCase( entry.getKey() ) ) {
                return entry.getValue();
            }
        }
        return null;
    }

    private static String readStream( InputStream input ) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int count;
        while ( ( count = input.read( buffer ) ) != -1 ) {
            out.write( buffer, 0, count );
        }
        return new String( out.toByteArray(), StandardCharsets.UTF_8 );
    }

    private static String injectStorageShim( String html, String shim ) {
        String tag = "<script>" + shim + "</script>";
        if ( html.contains( tag ) ) {
            return html;
        }
        String lower = html.toLowerCase( Locale.ROOT );

        int head = lower.indexOf( "<head" );
        if ( head >= 0 && head + 5 < lower.length() ) {
            char next = lower.charAt( head + 5 );
            if ( next == '>' || Character.isWhitespace( next ) ) {
                int end = lower.indexOf( '>', head );
                if ( end >= 0 ) {
                    return html.substring( 0, end + 1 ) + tag + html.substring( end + 1 );
                }
            }
        }

        int root = lower.indexOf( "<html" );
        if ( root >= 0 ) {
            int end = lower.indexOf( '>', root );
            if ( end >= 0 ) {
                return html.substring( 0, end + 1 ) + tag + html.substring( end + 1 );
            }
        }

        int doctype = lower.indexOf( "<!doctype" );
        if ( doctype >= 0 ) {
            int end = lower.indexOf( '>', doctype );
            if ( end >= 0 ) {
                return html.substring( 0, end + 1 ) + tag + html.substring( end + 1 );
            }
        }

        return tag + html;
    }

    private void applyImmersiveChrome() {
        Window window = getWindow();
        window.addFlags( WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS );
        window.setStatusBarColor( Color.TRANSPARENT );
        window.setNavigationBarColor( Color.TRANSPARENT );

        if ( Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ) {
            window.setStatusBarContrastEnforced( false );
            window.setNavigationBarContrastEnforced( false );
        }

        if ( Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ) {
            window.setDecorFitsSystemWindows( false );
        } else {
            window.getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION );
        }

        if ( Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ) {
            WindowManager.LayoutParams params = window.getAttributes();
            params.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes( params );
        }

        window.setSoftInputMode( WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE );

        mRoot.setOnApplyWindowInsetsListener( ( view, insets ) -> {
            int top;
            int bottom;
            int left;
            int right;

            if ( Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ) {
                Insets bars = insets.getInsets( WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout()
                    | WindowInsets.Type.ime() );
                top = bars.top;
                bottom = bars.bottom;
                left = bars.left;
                right = bars.right;
            } else {
                top = insets.getSystemWindowInsetTop();
                bottom = insets.getSystemWindowInsetBottom();
                left = insets.getSystemWindowInsetLeft();
                right = insets.getSystemWindowInsetRight();
            }

            view.setPadding( left, top, right, bottom );
            return insets;
        } );
        mRoot.requestApplyInsets();
    }

    private boolean isSystemNightMode() {
        int mode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return mode == Configuration.UI_MODE_NIGHT_YES;
    }

    private void applyThemeChrome( boolean dark ) {
        mDarkChrome = dark;
        int barColor = dark ? BAR_COLOR_DARK : BAR_COLOR_LIGHT;

        getWindow().setBackgroundDrawable( new ColorDrawable( barColor ) );
        if ( mWebView != null ) {
            mWebView.setBackgroundColor( barColor );
        }

        updateSystemBarAppearance();
    }

    private void updateSystemBarAppearance() {
        if ( Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if ( controller == null ) {
                return;
            }
            int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            controller.setSystemBarsAppearance( mDarkChrome ? 0 : mask, mask );
            return;
        }

        int flags = getWindow().getDecorView().getSystemUiVisibility();
        int lightBars = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if ( Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ) {
            lightBars |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        }
        flags = mDarkChrome ? ( flags & ~lightBars ) : ( flags | lightBars );
        getWindow().getDecorView().setSystemUiVisibility( flags );
    }

    private static String resolveFileName( String url, String contentDisposition, String mimeType ) {
        if ( contentDisposition != null ) {
            String marker = "filename*=UTF-8''";
            int index = contentDisposition.indexOf( marker );
            if ( index >= 0 ) {
                String encoded = contentDisposition.substring( index + marker.length() );
                int end = encoded.indexOf( ';' );
                if ( end >= 0 ) {
                    encoded = encoded.substring( 0, end );
                }
                try {
                    String name = URLDecoder.decode( encoded, "UTF-8" );
                    if ( !name.isEmpty() ) {
                        return name;
                    }
                } catch ( IllegalArgumentException | UnsupportedEncodingException e ) {
                    Log.w( TAG, "文件名解析失败", e );
                }
            }
        }
        return URLUtil.guessFileName( url, contentDisposition, mimeType );
    }

    private boolean hasStoragePermission() {
        if ( Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ) {
            return Environment.isExternalStorageManager();
        }
        return checkSelfPermission( Manifest.permission.WRITE_EXTERNAL_STORAGE )
               == PackageManager.PERMISSION_GRANTED;
    }

    private void requestStoragePermission() {
        if ( Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ) {
            try {
                Intent intent = new Intent( Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                                            Uri.parse( "package:" + getPackageName() ) );
                startActivity( intent );
            } catch ( Exception e ) {
                Log.w( TAG, "无法打开应用授权页, 尝试全局页面", e );
                try {
                    startActivity( new Intent( Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION ) );
                } catch ( Exception ignored ) {
                    Log.e( TAG, "系统不支持所有文件访问权限设置页" );
                }
            }
            return;
        }
        requestPermissions( new String[]{ Manifest.permission.READ_EXTERNAL_STORAGE,
                                          Manifest.permission.WRITE_EXTERNAL_STORAGE },
                            REQ_STORAGE );
    }

    private void requestNotificationPermission() {
        if ( Build.VERSION.SDK_INT < 33 ) {
            return;
        }
        if ( checkSelfPermission( Manifest.permission.POST_NOTIFICATIONS )
             == PackageManager.PERMISSION_GRANTED ) {
            return;
        }
        requestPermissions( new String[]{ Manifest.permission.POST_NOTIFICATIONS },
                            REQ_NOTIFICATIONS );
    }

    private void startFlow() {
        if ( mFlowStarted ) {
            return;
        }
        mFlowStarted = true;

        requestNotificationPermission();
        FileSafeService.start( this );
        pollService( 0 );
    }

    private void pollService( final int attempt ) {
        if ( FileSafeService.isRunning() ) {
            Log.i( TAG, "服务就绪: " + FileSafeService.baseUrl() );
            hideMessage();
            mWebView.loadUrl( FileSafeService.baseUrl() );
            return;
        }

        if ( attempt >= MAX_WAIT_ATTEMPTS ) {
            Log.e( TAG, "服务启动超时" );
            showMessage( getString( R.string.service_start_failed ), false );
            return;
        }

        mHandler.postDelayed( () -> pollService( attempt + 1 ), WAIT_INTERVAL_MS );
    }

    private void showStorageHint() {
        mWebView.setVisibility( View.GONE );
        mErrorView.setVisibility( View.GONE );
        mPermissionPanel.setVisibility( View.VISIBLE );
    }

    private void showMessage( String text, boolean openSettings ) {
        mPermissionPanel.setVisibility( View.GONE );
        mWebView.setVisibility( View.GONE );
        mErrorView.setText( text );
        mErrorView.setVisibility( View.VISIBLE );
        mErrorView.setOnClickListener( openSettings ? v -> requestStoragePermission() : null );
    }

    private void hideMessage() {
        mPermissionPanel.setVisibility( View.GONE );
        mErrorView.setVisibility( View.GONE );
        mErrorView.setOnClickListener( null );
        mWebView.setVisibility( View.VISIBLE );
    }

    @Override
    public void onRequestPermissionsResult( int requestCode, String[] permissions,
                                            int[] grantResults ) {
        super.onRequestPermissionsResult( requestCode, permissions, grantResults );
        if ( requestCode == REQ_STORAGE ) {
            if ( hasStoragePermission() ) {
                hideMessage();
                startFlow();
            } else {
                showStorageHint();
            }
        }
    }

    @Override
    protected void onActivityResult( int requestCode, int resultCode, Intent data ) {
        if ( requestCode == REQ_PICK_DIR || requestCode == REQ_PICK_EXPORT_DIR ) {
            String path = null;
            if ( resultCode == RESULT_OK && data != null && data.getData() != null ) {
                path = treeUriToPath( data.getData() );
                if ( path == null ) {
                    Log.w( TAG, "无法解析所选目录: " + data.getData() );
                }
            }
            String callback = requestCode == REQ_PICK_DIR
                ? "window.__filesafeOnDirectoryPicked"
                : "window.__filesafeOnExportDirPicked";
            deliverPickedDirectory( callback, path );
            return;
        }
        super.onActivityResult( requestCode, resultCode, data );
    }

    private static String treeUriToPath( Uri uri ) {
        String authority = uri.getAuthority();
        String docId = null;

        try {
            if ( DocumentsContract.isTreeUri( uri ) ) {
                docId = DocumentsContract.getTreeDocumentId( uri );
            }
        } catch ( Exception ignored ) {
        }

        if ( docId == null ) {
            List<String> segments = uri.getPathSegments();
            if ( segments != null && segments.size() >= 2 && "tree".equals( segments.get( 0 ) ) ) {
                docId = segments.get( 1 );
            }
        }
        if ( docId == null ) {
            return null;
        }

        int colon = docId.indexOf( ':' );
        String volume = colon >= 0 ? docId.substring( 0, colon ) : docId;
        String relative = colon >= 0 ? docId.substring( colon + 1 ) : "";

        if ( "com.android.externalstorage.documents".equals( authority ) ) {
            String root = "primary".equalsIgnoreCase( volume )
                ? Environment.getExternalStorageDirectory().getAbsolutePath()
                : "/storage/" + volume;
            return relative.isEmpty() ? root : root + "/" + relative;
        }

        if ( "com.android.providers.downloads.documents".equals( authority ) ) {
            return Environment.getExternalStoragePublicDirectory(
                Environment.DIRECTORY_DOWNLOADS ).getAbsolutePath();
        }

        return null;
    }

    private void deliverPickedDirectory( String callback, String path ) {
        Log.i( TAG, "目录选择结果: " + callback + " -> " + path );
        if ( mWebView == null ) {
            return;
        }
        String arg = path == null ? "null" : JSONObject.quote( path );
        mWebView.evaluateJavascript(
            callback + "&&" + callback + "(" + arg + ");", null );
    }

    private final class JsBridge {

        @JavascriptInterface
        public boolean hasDirectoryPicker() {
            return true;
        }

        @JavascriptInterface
        public void pickDirectory() {
            runOnUiThread( () -> launchDirectoryPicker( REQ_PICK_DIR ) );
        }

        @JavascriptInterface
        public void pickExportDirectory() {
            runOnUiThread( () -> launchDirectoryPicker( REQ_PICK_EXPORT_DIR ) );
        }

        @JavascriptInterface
        public void setTheme( String theme ) {
            boolean dark = !"light".equals( theme );
            runOnUiThread( () -> applyThemeChrome( dark ) );
        }

        @JavascriptInterface
        public String storageGet( String key ) {
            if ( key == null ) {
                return null;
            }
            return webStoragePrefs().getString( key, null );
        }

        @JavascriptInterface
        public void storageSet( String key, String value ) {
            if ( key == null ) {
                return;
            }
            webStoragePrefs().edit().putString( key, value == null ? "" : value ).apply();
        }

        @JavascriptInterface
        public void storageRemove( String key ) {
            if ( key == null ) {
                return;
            }
            webStoragePrefs().edit().remove( key ).apply();
        }

        @JavascriptInterface
        public void storageClear() {
            webStoragePrefs().edit().clear().apply();
        }

        @JavascriptInterface
        public String storageKeys() {
            JSONArray keys = new JSONArray();
            for ( String key : webStoragePrefs().getAll().keySet() ) {
                keys.put( key );
            }
            return keys.toString();
        }
    }

    private void launchDirectoryPicker( int requestCode ) {
        Intent intent = new Intent( Intent.ACTION_OPEN_DOCUMENT_TREE );
        intent.addFlags( Intent.FLAG_GRANT_READ_URI_PERMISSION );
        try {
            startActivityForResult( intent, requestCode );
        } catch ( Exception e ) {
            Log.w( TAG, "无法启动目录选择器", e );
            String callback = requestCode == REQ_PICK_DIR
                ? "window.__filesafeOnDirectoryPicked"
                : "window.__filesafeOnExportDirPicked";
            deliverPickedDirectory( callback, null );
        }
    }

    @Override
    public void onBackPressed() {
        if ( mWebView == null ) {
            finishAfterBackPress();
            return;
        }
        mWebView.evaluateJavascript(
            "(function(){try{return window.__filesafeBack?window.__filesafeBack():false;}catch(e){return false;}})()",
            value -> {
                if ( "true".equals( value ) ) {
                    mLastBackTime = 0;
                    return;
                }
                if ( mWebView != null && mWebView.canGoBack() ) {
                    mWebView.goBack();
                    mLastBackTime = 0;
                    return;
                }
                finishAfterBackPress();
            } );
    }

    private void finishAfterBackPress() {
        long now = SystemClock.uptimeMillis();
        if ( now - mLastBackTime > EXIT_BACK_INTERVAL_MS ) {
            mLastBackTime = now;
            Toast.makeText( this, getString( R.string.press_again_to_exit ), Toast.LENGTH_SHORT ).show();
            return;
        }
        mLastBackTime = 0;
        super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        mHandler.removeCallbacksAndMessages( null );

        if ( mWebView != null ) {
            mWebView.stopLoading();
            mWebView.setWebViewClient( new WebViewClient() );
            mWebView.destroy();
            mWebView = null;
        }
        super.onDestroy();
    }
}