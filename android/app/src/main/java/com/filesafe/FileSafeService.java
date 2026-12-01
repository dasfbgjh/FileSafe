package com.filesafe;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Environment;
import android.os.IBinder;
import android.util.Log;

import java.io.File;

public class FileSafeService extends Service {

    public static final String HOST = "127.0.0.1";

    public static final String ACTION_STOP = "com.filesafe.action.STOP";

    private static final String TAG = "FileSafe";
    private static final String CHANNEL_ID = "filesafe_service";
    private static final int NOTIFICATION_ID = 1001;

    private boolean mStarted = false;

    public static void start( Context context ) {
        Intent intent = new Intent( context, FileSafeService.class );
        if ( Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ) {
            context.startForegroundService( intent );
        } else {
            context.startService( intent );
        }
    }

    public static void stop( Context context ) {
        context.stopService( new Intent( context, FileSafeService.class ) );
    }

    public static boolean isRunning() {
        return NativeBridge.isRunning();
    }

    public static String baseUrl() {
        return "http://" + HOST + ":" + NativeBridge.getPort() + "/";
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
    }

    @Override
    public int onStartCommand( Intent intent, int flags, int startId ) {
        if ( intent != null && ACTION_STOP.equals( intent.getAction() ) ) {
            stopSelf();
            return START_NOT_STICKY;
        }

        if ( mStarted ) {
            return START_NOT_STICKY;
        }

        startForegroundCompat();

        if ( !startNative() ) {
            Log.e( TAG, "原生服务启动失败" );
            stopSelf();
            return START_NOT_STICKY;
        }

        mStarted = true;
        updateNotification();
        Log.i( TAG, "前台服务已启动: " + baseUrl() );
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        if ( mStarted ) {
            NativeBridge.stop();
            mStarted = false;
            Log.i( TAG, "前台服务已停止" );
        }
        stopForeground( STOP_FOREGROUND_REMOVE );
        super.onDestroy();
    }

    @Override
    public IBinder onBind( Intent intent ) {
        return null;
    }

    private boolean startNative() {
        File dataDir = new File( Environment.getExternalStorageDirectory(), ".FileSafe" );
        File outputDir = Environment.getExternalStoragePublicDirectory( Environment.DIRECTORY_DOWNLOADS );

        if ( !ensureDir( dataDir ) || !ensureDir( outputDir ) ) {
            Log.e( TAG, "存储目录不可用: " + dataDir + " / " + outputDir );
            return false;
        }

        return NativeBridge.start( dataDir.getAbsolutePath(), outputDir.getAbsolutePath(), HOST, 0 );
    }

    private static boolean ensureDir( File dir ) {
        return dir.isDirectory() || dir.mkdirs();
    }

    private void startForegroundCompat() {
        Notification notification = buildNotification();
        if ( Build.VERSION.SDK_INT >= 34 ) {
            startForeground( NOTIFICATION_ID, notification,
                             ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE );
        } else {
            startForeground( NOTIFICATION_ID, notification );
        }
    }

    private void updateNotification() {
        NotificationManager manager = (NotificationManager) getSystemService( Context.NOTIFICATION_SERVICE );
        manager.notify( NOTIFICATION_ID, buildNotification() );
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent( this, MainActivity.class );
        openIntent.setFlags( Intent.FLAG_ACTIVITY_SINGLE_TOP );
        PendingIntent openPending = PendingIntent.getActivity( this, 0, openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE );

        Intent stopIntent = new Intent( this, FileSafeService.class ).setAction( ACTION_STOP );
        PendingIntent stopPending = PendingIntent.getService( this, 1, stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE );

        Notification.Builder builder;
        if ( Build.VERSION.SDK_INT >= Build.VERSION_CODES.O ) {
            builder = new Notification.Builder( this, CHANNEL_ID );
        } else {
            builder = new Notification.Builder( this );
        }

        return builder
            .setContentTitle( getString( R.string.notification_title ) )
            .setContentText( mStarted
                ? getString( R.string.notification_text )
                : getString( R.string.notification_text_starting ) )
            .setSmallIcon( R.drawable.ic_notification )
            .setContentIntent( openPending )
            .setOngoing( true )
            .addAction( 0, getString( R.string.notification_stop ), stopPending )
            .build();
    }

    private void createNotificationChannel() {
        if ( Build.VERSION.SDK_INT < Build.VERSION_CODES.O ) {
            return;
        }

        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID, getString( R.string.notification_channel ),
            NotificationManager.IMPORTANCE_LOW );
        channel.setShowBadge( false );

        NotificationManager manager = getSystemService( NotificationManager.class );
        manager.createNotificationChannel( channel );
    }
}