#if defined( __ANDROID__ )

#include "FileSafeService.h"
#include "Logger.hpp"

#include <android/log.h>
#include <jni.h>

#include <cstddef>
#include <memory>
#include <mutex>
#include <string>

namespace {

constexpr const char *kLogTag = "FileSafe";
constexpr std::size_t kMaxLogChunk = 4000;

std::mutex g_mutex;
std::unique_ptr<filesafe::Service> g_service;

int priorityOf( LOG_CLASS::Level level ) {
    switch ( level ) {
    case LOG_CLASS::Level::DEBUG:
        return ANDROID_LOG_DEBUG;
    case LOG_CLASS::Level::LOG:
        return ANDROID_LOG_VERBOSE;
    case LOG_CLASS::Level::INFO:
        return ANDROID_LOG_INFO;
    case LOG_CLASS::Level::WARN:
        return ANDROID_LOG_WARN;
    case LOG_CLASS::Level::ERR:
        return ANDROID_LOG_ERROR;
    default:
        return ANDROID_LOG_DEFAULT;
    }
}

const char *levelTag( LOG_CLASS::Level level ) {
    switch ( level ) {
    case LOG_CLASS::Level::DEBUG:
        return " [D]:";
    case LOG_CLASS::Level::LOG:
        return " [L]:";
    case LOG_CLASS::Level::INFO:
        return " [I]:";
    case LOG_CLASS::Level::WARN:
        return " [W]:";
    case LOG_CLASS::Level::ERR:
        return " [E]:";
    default:
        return " [U]:";
    }
}

void writeToLogcat( int priority, const std::string &line ) {
    if ( line.empty() ) {
        return;
    }

    for ( std::size_t offset = 0; offset < line.size(); offset += kMaxLogChunk ) {
        std::string chunk = line.substr( offset, kMaxLogChunk );
        __android_log_write( priority, kLogTag, chunk.c_str() );
    }
}

bool logcatCallback( LOG_CLASS::Level level, const std::string &timestamp, const std::string &message,
                     const std::string &fileName, int lineNumber, const std::string &func ) {
    const int priority = priorityOf( level );
    const std::string prefix = timestamp + levelTag( level );

    std::size_t begin = 0;
    while ( true ) {
        std::size_t end = message.find( '\n', begin );
        std::size_t count = ( end == std::string::npos ) ? std::string::npos : end - begin;

        std::string text = prefix + message.substr( begin, count );
        if ( !fileName.empty() ) {
            text += " [" + fileName + ":" + std::to_string( lineNumber ) + "] " + func;
        }
        writeToLogcat( priority, text );

        if ( end == std::string::npos ) {
            break;
        }
        begin = end + 1;
    }

    return true;
}

void installLogcatCallback() {
    static std::once_flag once;
    std::call_once( once, [] {
        logger::logForward();
        LOG_CLASS::getInstance().setLogCallback( &logcatCallback );
    } );
}

std::string fromJString( JNIEnv *env, jstring value ) {
    if ( value == nullptr ) {
        return {};
    }

    const char *text = env->GetStringUTFChars( value, nullptr );
    if ( text == nullptr ) {
        return {};
    }

    std::string result( text );
    env->ReleaseStringUTFChars( value, text );
    return result;
}

LOG_CLASS::Level levelFromInt( jint level ) {
    switch ( level ) {
    case 0:
        return LOG_CLASS::Level::DEBUG;
    case 1:
        return LOG_CLASS::Level::LOG;
    case 2:
        return LOG_CLASS::Level::INFO;
    case 3:
        return LOG_CLASS::Level::WARN;
    case 4:
        return LOG_CLASS::Level::ERR;
    default:
        return LOG_CLASS::Level::INFO;
    }
}

} // namespace

extern "C" JNIEXPORT jboolean JNICALL
Java_com_filesafe_NativeBridge_start( JNIEnv *env, jclass, jstring dataDir, jstring outputDir,
                                      jstring host, jint port ) {
    installLogcatCallback();

    std::lock_guard<std::mutex> lock( g_mutex );

    if ( g_service ) {
        return JNI_TRUE;
    }

    if ( port < 0 || port > 65535 ) {
        LOG_ERROR << "Android 服务启动失败: 端口不合法";
        return JNI_FALSE;
    }

    filesafe::ServiceConfig config;
    config.dataDir = fromJString( env, dataDir );
    config.outputDir = fromJString( env, outputDir );
    config.port = static_cast<unsigned short>( port );

    std::string listenHost = fromJString( env, host );
    if ( !listenHost.empty() ) {
        config.host = listenHost;
    }

    std::unique_ptr<filesafe::Service> service( new filesafe::Service() );
    if ( !service->start( config ) ) {
        LOG_ERROR << "Android 服务启动失败";
        return JNI_FALSE;
    }

    g_service = std::move( service );
    LOG_INFO << "Android 服务已启动, 地址: " + config.host + ", 端口: " + std::to_string( g_service->port() );
    return JNI_TRUE;
}

extern "C" JNIEXPORT void JNICALL
Java_com_filesafe_NativeBridge_stop( JNIEnv *, jclass ) {
    std::lock_guard<std::mutex> lock( g_mutex );
    if ( !g_service ) {
        return;
    }

    g_service->stop();
    g_service.reset();
    LOG_INFO << "Android 服务已停止";
}

extern "C" JNIEXPORT jboolean JNICALL
Java_com_filesafe_NativeBridge_isRunning( JNIEnv *, jclass ) {
    std::lock_guard<std::mutex> lock( g_mutex );
    return ( g_service && g_service->running() ) ? JNI_TRUE : JNI_FALSE;
}

extern "C" JNIEXPORT jint JNICALL
Java_com_filesafe_NativeBridge_getPort( JNIEnv *, jclass ) {
    std::lock_guard<std::mutex> lock( g_mutex );
    return g_service ? static_cast<jint>( g_service->port() ) : 0;
}

extern "C" JNIEXPORT void JNICALL
Java_com_filesafe_NativeBridge_setLogLevel( JNIEnv *, jclass, jint level ) {
    installLogcatCallback();
    auto fun = LogLevelSwitch( LOG_CLASS::Level, logger::Level );

    LOG_CLASS::Level l = levelFromInt( level );
    logger::setLogLevel( fun( l ) );
    LOG_CLASS::getInstance().setLevel( l );
}

#endif // __ANDROID__