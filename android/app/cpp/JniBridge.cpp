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

int priorityOf( Logger::Level level ) {
    switch ( level ) {
    case Logger::Level::DEBUG:
        return ANDROID_LOG_DEBUG;
    case Logger::Level::LOG:
        return ANDROID_LOG_VERBOSE;
    case Logger::Level::INFO:
        return ANDROID_LOG_INFO;
    case Logger::Level::WARN:
        return ANDROID_LOG_WARN;
    case Logger::Level::ERR:
        return ANDROID_LOG_ERROR;
    default:
        return ANDROID_LOG_DEFAULT;
    }
}

const char *levelTag( Logger::Level level ) {
    switch ( level ) {
    case Logger::Level::DEBUG:
        return " [D]:";
    case Logger::Level::LOG:
        return " [L]:";
    case Logger::Level::INFO:
        return " [I]:";
    case Logger::Level::WARN:
        return " [W]:";
    case Logger::Level::ERR:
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

bool logcatCallback( Logger::Level level, const std::string &timestamp, const std::string &message,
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
        Logger::getInstance().setLogCallback( &logcatCallback );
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

Logger::Level levelFromInt( jint level ) {
    switch ( level ) {
    case 0:
        return Logger::Level::DEBUG;
    case 1:
        return Logger::Level::LOG;
    case 2:
        return Logger::Level::INFO;
    case 3:
        return Logger::Level::WARN;
    case 4:
        return Logger::Level::ERR;
    default:
        return Logger::Level::INFO;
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
    Logger::getInstance().setLevel( levelFromInt( level ) );
}

#endif // __ANDROID__