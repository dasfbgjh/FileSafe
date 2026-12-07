#include "FileSafeService.h"
#include "cli11/CLI11.hpp"
#include "Logger.hpp"
#include "windows.h"

namespace fs = std::filesystem;

namespace {

void setLogLevel( const std::string &text ) {
    std::string value;
    value.reserve( text.size() );
    for ( char c : text ) {
        value += static_cast<char>( std::tolower( static_cast<unsigned char>( c ) ) );
    }

    if ( value == "log" ) {
        LOG_CLASS::getInstance().setLevel( LOG_CLASS::Level::LOG );
        logger::setLogLevel( logger::Level::LOG );
        return;
    }
    if ( value == "info" ) {
        LOG_CLASS::getInstance().setLevel( LOG_CLASS::Level::INFO );
        logger::setLogLevel( logger::Level::INFO );
        return;
    }
    if ( value == "warn" ) {
        LOG_CLASS::getInstance().setLevel( LOG_CLASS::Level::WARN );
        logger::setLogLevel( logger::Level::WARN );
        return;
    }
    if ( value == "error" ) {
        LOG_CLASS::getInstance().setLevel( LOG_CLASS::Level::ERR );
        logger::setLogLevel( logger::Level::ERR );
        return;
    }
    LOG_CLASS::getInstance().setLevel( LOG_CLASS::Level::DEBUG );
    logger::setLogLevel( logger::Level::DEBUG );
}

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

fs::path resolveDir( const std::string &option, const char *defaultName ) {
    if ( option.empty() ) {
        return appDirectory() / defaultName;
    }

    fs::path path = fs::u8path( option );
    if ( path.is_relative() ) {
        path = appDirectory() / path;
    }

    std::error_code ec;
    fs::path normalized = fs::weakly_canonical( path, ec );
    return ec ? path.lexically_normal() : normalized;
}

} // namespace

int main( int argc, char *argv[] ) {
#ifdef _WIN32
    system( "chcp 65001 >nul" );
#endif

    appDirectory( argc > 0 ? argv[0] : nullptr );
    CLI::App cli{ "FileSafe 文件加密服务" };
    cli.set_help_flag( "-h,--help", "显示帮助信息并退出" );

    int port = 8080;
    std::string host = "127.0.0.1";
    std::string logLevel = "info";
    std::string dataDirOption;
    std::string outputDirOption;

    cli.add_option( "-H,--host", host, "监听地址" )
        ->default_val( "127.0.0.1" );
    cli.add_option( "-p,--port", port, "监听端口" )
        ->default_val( 8080 )
        ->check( CLI::Range( 1, 65535 ) );
    cli.add_option( "-l,--log-level", logLevel, "日志等级: debug/log/info/warn/error" )
        ->default_val( "info" )
        ->check( CLI::IsMember( { "debug", "log", "info", "warn", "error" }, CLI::ignore_case ) );
    cli.add_option( "-d,--data-dir", dataDirOption, "存储目录（默认: 程序目录下的 data）" );
    cli.add_option( "-o,--output-dir", outputDirOption, "导出目录（默认: 程序目录下的 output）" );

    CLI11_PARSE( cli, argc, argv );

    logger::logForward();
    setLogLevel( logLevel );

    unsigned short listenPort = static_cast<unsigned short>( port );
    fs::path dataDir = resolveDir( dataDirOption, "data" );
    fs::path outputDir = resolveDir( outputDirOption, "output" );

    LOG_INFO << "程序启动, 地址: " + host + ", 端口: " + std::to_string( listenPort ) + ", 日志等级: " + logLevel;
    LOG_DEBUG << "程序所在目录: " + appDirectory().u8string();
    LOG_INFO << "存储目录: " + dataDir.u8string();
    LOG_INFO << "导出目录: " + outputDir.u8string();

    filesafe::ServiceConfig config;
    config.dataDir = dataDir;
    config.outputDir = outputDir;
    config.host = host;
    config.port = listenPort;

    filesafe::Service service;
    if ( !service.start( config ) ) {
        LOG_ERROR << "程序异常退出";
        return 1;
    }

    LOG_INFO << "服务运行中, 按 Ctrl+C 退出";
    service.wait();
    service.stop();
    LOG_INFO << "程序正常退出";
    return 0;
}