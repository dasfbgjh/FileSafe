#include "FileSafeService.h"
#include "webview/WebviewWidget.h"
#include "webview/EventLoop.h"
#include "AppInfo.h"
#include "common/Utils.h"
#include "common/Logger.hpp"

namespace fs = std::filesystem;
namespace {

constexpr const char *kVirtualHost = "file-safe.app";

std::string localToUtf8( const std::string &local ) {
#ifdef _WIN32
    if ( local.empty() )
        return "";
    int wlen = MultiByteToWideChar( CP_ACP, 0, local.c_str(), -1, nullptr, 0 );
    if ( wlen <= 0 )
        return local;
    std::wstring wstr( wlen, 0 );
    MultiByteToWideChar( CP_ACP, 0, local.c_str(), -1, &wstr[0], wlen );
    int len = WideCharToMultiByte( CP_UTF8, 0, wstr.c_str(), -1,
                                   nullptr, 0, nullptr, nullptr );
    if ( len <= 0 )
        return local;
    std::string result( len, 0 );
    WideCharToMultiByte( CP_UTF8, 0, wstr.c_str(), -1,
                         &result[0], len, nullptr, nullptr );
    return result;
#else
    return local;
#endif
}

fs::path appDirectory( const char *argv0 = nullptr ) {
    static fs::path g_appDirectory;
    if ( !argv0 )
        return g_appDirectory;
    std::error_code ec;
    if ( *argv0 ) {
        fs::path exe = fs::absolute( localToUtf8( argv0 ), ec );
        if ( !ec && !exe.parent_path().empty() ) {
            g_appDirectory = exe.parent_path();
            return g_appDirectory;
        }
        ec.clear();
    }
    fs::path cwd = fs::current_path( ec );
    g_appDirectory = ec ? fs::path( "." ) : cwd;
    return g_appDirectory;
}

json::value pickResult( const std::string &path ) {
    if ( path.empty() )
        return json::value( nullptr );
    return json::value( path );
}

std::string trim( const std::string &text ) {
    size_t begin = text.find_first_not_of( " \t\r\n" );
    if ( begin == std::string::npos )
        return {};
    size_t end = text.find_last_not_of( " \t\r\n" );
    return text.substr( begin, end - begin + 1 );
}

std::string loadInjectScript( const std::string &homeUrl ) {
    std::string script = utils::readResource( "/inject.js" );
    const std::string token = "__FILESAFE_HOME_URL__";
    size_t pos = script.find( token );
    if ( pos != std::string::npos )
        script.replace( pos, token.size(), homeUrl );
    return script;
}

std::string serviceHomeUrl( unsigned short port ) {
    return "http://127.0.0.1:" + std::to_string( port ) + "/index.html";
}

std::string errorPage( const std::string &message ) {
    return "<!DOCTYPE html><html lang=\"zh-CN\"><head><meta charset=\"utf-8\">"
           "<style>body{margin:0;height:100vh;display:flex;align-items:center;"
           "justify-content:center;background:#0f172a;color:#e2e8f0;"
           "font-family:'Segoe UI',sans-serif;font-size:14px}</style></head>"
           "<body><div>" +
           message + "</div></body></html>";
}

} // namespace

int main( int argc, char *argv[] ) {
#if APP_BUILD_RELEASE == 0
    system( "chcp 65001 >nul" );
#endif

    appDirectory( argc > 0 ? argv[0] : nullptr );
    logger::logForward();
    LOG_CLASS::getInstance().setLevel( LOG_CLASS::Level::INFO );

    filesafe::ServiceConfig serviceConfig;
    serviceConfig.dataDir = appDirectory() / "data";
    serviceConfig.outputDir = appDirectory() / "output";
    serviceConfig.host = "127.0.0.1";
    serviceConfig.port = 0;

    filesafe::Service service;

    auto startService = [&]( const std::filesystem::path &dataDir, unsigned short port ) -> bool {
        std::error_code ec;
        std::filesystem::create_directories( dataDir, ec );
        if ( !std::filesystem::is_directory( dataDir ) ) {
            LOG_ERROR << "数据目录不可用: " << dataDir;
            return false;
        }

        filesafe::ServiceConfig config = serviceConfig;
        config.dataDir = dataDir;
        config.port = port;
        if ( !service.start( config ) && config.port != 0 ) {
            config.port = 0;
            service.start( config );
        }
        if ( !service.running() )
            return false;

        serviceConfig = config;
        return true;
    };

    bool serviceStarted = startService( serviceConfig.dataDir, serviceConfig.port );
    if ( !serviceStarted ) {
        LOG_ERROR << "FileSafe 服务启动失败";
        service.stop();
        return 1;
    }

    EventLoop loop;
    WebviewWidget w;

    WebviewWidget::Config cfg;
    cfg.window.title = "FileSafe";
    cfg.window.width = 1800;
    cfg.window.height = 1200;
    cfg.window.center = true;
    cfg.window.noBorder = true;
    cfg.window.transparentBackground = true;
    cfg.window.icon = utils::iconFromResource( "/html/favicon.ico" );
    cfg.webview.devToolsEnabled = false;
    cfg.webview.defaultContextMenusEnabled = false;
    cfg.webview.zoomControlEnabled = false;

    w.setNewWindowRequestedCallback( []( const std::string &, bool, WebView * ) -> bool {
        return true;
    } );

    w.bind( "hasDirectoryPicker", []( const json::array &, WebView * ) -> json::value {
        return true;
    } );

    w.bind( "pickDirectory", [&w]( const json::array &, WebView * ) -> json::value {
        return pickResult( utils::selectFolderDialog( w.getHwnd(), "选择目录" ) );
    } );

    w.bind( "pickExportDirectory", [&w]( const json::array &, WebView * ) -> json::value {
        return pickResult( utils::selectFolderDialog( w.getHwnd(), "选择导出目录" ) );
    } );

    w.bind( "getServiceInfo", [&]( const json::array &, WebView * ) -> json::value {
        json::object info;
        info["dataDir"] = serviceConfig.dataDir.u8string();
        info["outputDir"] = serviceConfig.outputDir.u8string();
        info["homeUrl"] = service.running() ? serviceHomeUrl( service.port() ) : std::string();
        return info;
    } );

    w.bind( "setDataDir", [&]( const json::array &args, WebView * ) -> json::value {
        json::object result;
        result["ok"] = false;

        std::string dir;
        if ( !args.empty() && args[0].is_string() )
            dir = trim( std::string( args[0].as_string() ) );
        if ( dir.empty() ) {
            result["error"] = "数据目录不能为空";
            return result;
        }

        std::filesystem::path target = fs::u8path( dir );
        if ( !target.is_absolute() ) {
            result["error"] = "数据目录必须是绝对路径";
            return result;
        }

        unsigned short port = service.port();
        std::filesystem::path previous = serviceConfig.dataDir;

        service.stop();
        if ( !startService( target, port ) ) {
            startService( previous, port );
            result["error"] = "切换数据目录失败，已恢复原目录";
            return result;
        }

        result["ok"] = true;
        result["dataDir"] = serviceConfig.dataDir.u8string();
        result["homeUrl"] = serviceHomeUrl( service.port() );
        return result;
    } );

    std::string injectScript;
    if ( serviceStarted )
        injectScript = loadInjectScript( serviceHomeUrl( service.port() ) );

    w.create( cfg, [&]( bool success, WebviewWidget *ptr ) {
        if ( !success ) {
            LOG_WARN << "webview create fail !";
            EventLoop::quit( 1 );
            return;
        }
        if ( !serviceStarted ) {
            ptr->navigateToString( errorPage( "FileSafe 服务启动失败，请检查程序目录是否可写。" ) );
            return;
        }
        if ( !injectScript.empty() )
            ptr->addScriptToExecuteOnDocumentCreated( injectScript );
        ptr->setVirtualHostNameForResources( kVirtualHost, "/html" );
        ptr->navigate( ptr->getResourceUrl( "/window.html" ) );
    } );

    loop.exec();

    service.stop();
    return 0;
}