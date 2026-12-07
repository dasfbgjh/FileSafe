#include "App.h"
#include "Logger.hpp"
#include "Utils.h"
#ifdef HTTP_ENABLE_PROXY
#include "http/HttpClient.h"
#endif

#include <boost/json.hpp>

#include <algorithm>
#include <chrono>
#include <cctype>
#include <cstddef>
#include <cstdint>
#include <cstdlib>
#include <filesystem>
#include <memory>
#include <string>
#include <utility>
#include <vector>

namespace fs = std::filesystem;

namespace {

boost::json::array filesJson( const std::vector<cryptostore::FileEntry> &files ) {
    boost::json::array items;
    for ( const auto &entry : files ) {
        boost::json::object item;
        item["id"] = entry.id;
        item["path"] = cfs::utils::toJsonString( entry.path );
        item["size"] = entry.size;
        items.push_back( std::move( item ) );
    }
    return items;
}

bool isMobileUserAgent( const std::string &userAgent ) {
    std::string lower;
    lower.reserve( userAgent.size() );
    for ( char c : userAgent ) {
        lower += static_cast<char>( std::tolower( static_cast<unsigned char>( c ) ) );
    }

    const char *keywords[] = { "mobile", "android", "iphone", "ipad", "ipod",
                               "windows phone", "blackberry", "opera mini", "iemobile" };
    for ( const char *keyword : keywords ) {
        if ( lower.find( keyword ) != std::string::npos ) {
            return true;
        }
    }
    return false;
}

#ifdef HTTP_ENABLE_PROXY

constexpr std::size_t kProxyMaxBodyBytes = 32 * 1024 * 1024;
constexpr int kProxyDefaultTimeoutMs = 10000;
constexpr int kProxyMinTimeoutMs = 1000;
constexpr int kProxyMaxTimeoutMs = 30000;

bool isBlockedAddress( const boost::asio::ip::address &address ) {
    if ( address.is_loopback() || address.is_unspecified() || address.is_multicast() ) {
        return true;
    }

    if ( address.is_v4() ) {
        const std::uint32_t value = address.to_v4().to_uint();
        if ( ( value >> 24 ) == 0 ) {
            return true;
        }
        if ( ( value >> 24 ) == 10 ) {
            return true;
        }
        if ( ( value >> 20 ) == 0xAC1 ) {
            return true;
        }
        if ( ( value >> 16 ) == 0xC0A8 ) {
            return true;
        }
        if ( ( value >> 16 ) == 0xA9FE ) {
            return true;
        }
        if ( ( value >> 22 ) == 0x191 ) {
            return true;
        }
        if ( ( value >> 24 ) >= 224 ) {
            return true;
        }
        return false;
    }

    const boost::asio::ip::address_v6 v6 = address.to_v6();
    if ( v6.is_v4_mapped() ) {
        return isBlockedAddress( boost::asio::ip::make_address_v4( boost::asio::ip::v4_mapped, v6 ) );
    }
    if ( v6.is_link_local() || v6.is_site_local() ) {
        return true;
    }

    const auto bytes = v6.to_bytes();
    if ( ( bytes[0] & 0xFE ) == 0xFC ) {
        return true;
    }
    return false;
}

bool resolveProxyTarget( const std::string &host, const std::string &port, std::string &error ) {
    try {
        boost::asio::io_context ioc;
        http::tcp::resolver resolver( ioc );
        const auto results = resolver.resolve( host, port );
        std::size_t count = 0;
        for ( const auto &item : results ) {
            ++count;
            if ( isBlockedAddress( item.endpoint().address() ) ) {
                error = "目标地址不允许访问: " + item.endpoint().address().to_string();
                return false;
            }
        }
        if ( count == 0 ) {
            error = "无法解析目标主机: " + host;
            return false;
        }
        return true;
    } catch ( const std::exception &e ) {
        error = "无法解析目标主机: " + host + " (" + e.what() + ")";
        return false;
    }
}

bool isForwardedHeader( const std::string &name ) {
    static const char *const names[] = { "content-type",
                                         "content-disposition",
                                         "content-encoding",
                                         "content-language",
                                         "cache-control",
                                         "etag",
                                         "last-modified",
                                         "expires",
                                         "location",
                                         "accept-ranges",
                                         "content-range" };
    for ( const char *item : names ) {
        if ( cfs::utils::equalsIgnoreCase( name, item ) ) {
            return true;
        }
    }
    return false;
}
#endif

} // namespace

App::App( const fs::path &dataDir, const fs::path &outputDir )
    : m_dataDir( dataDir ),
      m_outputDir( outputDir ),
      m_store( dataDir ),
      m_queue( m_store ) {
}

App::~App() {
    m_queue.stop();
}

bool App::start( unsigned short port, const std::string &host ) {
    if ( m_running ) {
        return true;
    }

    LOG_INFO << "正在注册 HTTP 路由";
    registerRoutes();

    if ( !m_server.listen( host, port ) ) {
        LOG_ERROR << "监听端口失败: " + host + ":" + std::to_string( port );
        return false;
    }

    LOG_INFO << "HTTP 服务已启动: http://" + host + ":" + std::to_string( m_server.port() );
    LOG_INFO << "存储目录: " << m_dataDir;
    LOG_INFO << "导出目录: " << m_outputDir;

    m_queue.setCompletionHandler( [this]( const std::string &store, const cryptostore::StoreInfo &info ) {
        m_sessions.refreshDir( store, info );
    } );

    m_queue.start();

    m_running = true;
    m_ioThread = std::thread( [this] {
        LOG_INFO << "开始处理请求";
        m_server.getIoContext().run();
        LOG_INFO << "事件循环已退出";
    } );
    return true;
}

void App::stop() {
    if ( !m_running ) {
        return;
    }
    m_running = false;

    m_server.stop();
    if ( m_ioThread.joinable() ) {
        m_ioThread.join();
    }

    LOG_INFO << "正在停止任务队列";
    m_queue.stop();
    LOG_INFO << "服务已停止";
}

void App::wait() {
    if ( m_ioThread.joinable() ) {
        m_ioThread.join();
    }
}

bool App::running() const {
    return m_running;
}

unsigned short App::port() const {
    return m_server.port();
}

void App::fail( Response &resp, int code, const std::string &reason, const std::string &message ) {
    LOG_WARN << "请求处理失败: " + std::to_string( code ) + " " + reason + ", 原因: " + message;
    resp.setStatus( code, reason );
    resp.setText( message );
}

bool App::resolvePassword( const boost::json::object &body, std::string &password, Response &resp ) {
    std::string encrypted = cfs::utils::jsonStringField( body, "password" );
    if ( encrypted.empty() ) {
        fail( resp, 400, "Bad Request", "密码不能为空" );
        return false;
    }

    if ( !m_passwordCipher.decryptPassword( encrypted, password ) || password.empty() ) {
        fail( resp, 400, "Bad Request", "密码解密失败，请刷新页面后重试" );
        return false;
    }

    return true;
}

void App::registerRoutes() {
    m_server.get( "/api/public-key", [this]( const Request &req, Response &resp ) { handlePublicKey( req, resp ); } );
    m_server.get( "/api/stores", [this]( const Request &req, Response &resp ) { handleStores( req, resp ); } );
    m_server.post( "/api/encrypt", [this]( const Request &req, Response &resp ) { handleEncrypt( req, resp ); } );
    m_server.get( "/api/tasks", [this]( const Request &req, Response &resp ) { handleTasks( req, resp ); } );
    m_server.post( "/api/open", [this]( const Request &req, Response &resp ) { handleOpen( req, resp ); } );
    m_server.post( "/api/add", [this]( const Request &req, Response &resp ) { handleAdd( req, resp ); } );
    m_server.post( "/api/delete", [this]( const Request &req, Response &resp ) { handleDelete( req, resp ); } );
    m_server.post( "/api/export", [this]( const Request &req, Response &resp ) { handleExport( req, resp ); } );
    m_server.get( "/api/file", [this]( const Request &req, Response &resp ) { handleFile( req, resp ); } );
    m_server.get( "/api/file/:token/*", [this]( const Request &req, Response &resp ) { handleFilePath( req, resp ); } );
    m_server.get( "/api/files", [this]( const Request &req, Response &resp ) { handleFiles( req, resp ); } );
#ifdef HTTP_ENABLE_PROXY
    m_server.any( "/api/proxy", [this]( const Request &req, Response &resp ) { handleProxy( req, resp ); } );
#endif
    m_server.get( "*", [this]( const Request &req, Response &resp ) { handleStatic( req, resp ); } );
}

void App::handlePublicKey( const Request &, Response &resp ) {
    if ( !m_passwordCipher.valid() ) {
        fail( resp, 500, "Internal Server Error", "服务端密钥未就绪" );
        return;
    }

    boost::json::object root;
    root["ok"] = true;
    root["algorithm"] = "RSA-OAEP-256";
    root["key"] = cfs::utils::toJsonString( m_passwordCipher.publicKeyPem() );
    root["maxBytes"] = m_passwordCipher.maxPlainBytes();

    LOG_DEBUG << "返回 RSA 公钥";
    resp.setJson( boost::json::serialize( root ) );
}

void App::handleStores( const Request &, Response &resp ) {
    boost::json::object root;
    root["ok"] = true;

    boost::json::array names;
    for ( const auto &name : m_store.listStores() ) {
        names.push_back( cfs::utils::toJsonString( name ) );
    }
    root["stores"] = std::move( names );

    LOG_DEBUG << "返回加密目录列表, 共 " + std::to_string( names.size() ) + " 个";
    resp.setJson( boost::json::serialize( root ) );
}

void App::handleEncrypt( const Request &req, Response &resp ) {
    boost::json::object body;
    if ( !cfs::utils::parseJsonObject( req.body, body ) ) {
        fail( resp, 400, "Bad Request", "请求体格式错误" );
        return;
    }

    std::string dir = cfs::utils::jsonStringField( body, "dir" );
    std::string password;
    if ( dir.empty() ) {
        fail( resp, 400, "Bad Request", "目录不能为空" );
        return;
    }
    if ( !resolvePassword( body, password, resp ) ) {
        return;
    }

    std::error_code ec;
    fs::path sourceDir = cfs::utils::toUtf8Path( dir );
    if ( !fs::exists( sourceDir, ec ) || !fs::is_directory( sourceDir, ec ) ) {
        fail( resp, 400, "Bad Request", "待加密目录不存在或不是目录: " + dir );
        return;
    }

    std::string id = m_queue.submitEncrypt( dir, password );
    if ( id.empty() ) {
        fail( resp, 500, "Internal Server Error", "创建加密任务失败" );
        return;
    }

    LOG_INFO << "已创建加密任务: " + id + ", 源目录: " + dir;

    boost::json::object root;
    root["ok"] = true;
    root["id"] = cfs::utils::toJsonString( id );
    resp.setStatus( 202, "Accepted" );
    resp.setJson( boost::json::serialize( root ) );
}

void App::handleTasks( const Request &, Response &resp ) {
    std::uint64_t finished = 0;
    auto tasks = m_queue.list( finished );

    boost::json::object root;
    root["ok"] = true;
    root["finished"] = finished;

    boost::json::array items;
    for ( const auto &task : tasks ) {
        boost::json::object item;
        item["id"] = cfs::utils::toJsonString( task.id );
        item["kind"] = cfs::utils::toJsonString( task.kind );
        item["title"] = cfs::utils::toJsonString( task.title );
        item["dir"] = cfs::utils::toJsonString( task.dir );
        item["state"] = cfs::utils::toJsonString( task.state );
        item["error"] = cfs::utils::toJsonString( task.error );
        item["current"] = cfs::utils::toJsonString( task.current );
        item["filesDone"] = static_cast<std::int64_t>( task.filesDone );
        item["filesTotal"] = static_cast<std::int64_t>( task.filesTotal );
        item["bytesDone"] = task.bytesDone;
        item["bytesTotal"] = task.bytesTotal;

        auto begin = ( task.startedAt != std::chrono::steady_clock::time_point{} )
                         ? task.startedAt
                         : task.createdAt;
        auto end = ( task.finishedAt != std::chrono::steady_clock::time_point{} )
                       ? task.finishedAt
                       : std::chrono::steady_clock::now();
        item["elapsed"] = std::chrono::duration<double>( end - begin ).count();

        items.push_back( std::move( item ) );
    }
    root["tasks"] = std::move( items );

    LOG_DEBUG << "返回任务列表, 进行中 " + std::to_string( tasks.size() ) +
                     " 个, 已完成 " + std::to_string( finished ) + " 个";
    resp.setJson( boost::json::serialize( root ) );
}

void App::handleOpen( const Request &req, Response &resp ) {
    boost::json::object body;
    if ( !cfs::utils::parseJsonObject( req.body, body ) ) {
        fail( resp, 400, "Bad Request", "请求体格式错误" );
        return;
    }

    std::string dir = cfs::utils::jsonStringField( body, "dir" );
    std::string password;
    if ( dir.empty() ) {
        fail( resp, 400, "Bad Request", "目录不能为空" );
        return;
    }
    if ( !resolvePassword( body, password, resp ) ) {
        return;
    }

    cryptostore::StoreInfo info;
    std::string error;
    if ( !m_store.openStore( dir, password, info, error ) ) {
        fail( resp, 403, "Forbidden", error );
        return;
    }

    std::string token = m_sessions.create( dir, password, info );
    if ( token.empty() ) {
        fail( resp, 500, "Internal Server Error", "创建会话失败" );
        return;
    }

    LOG_INFO << "已打开加密目录: " + dir + ", 文件数: " + std::to_string( info.files.size() );

    boost::json::object root;
    root["ok"] = true;
    root["token"] = cfs::utils::toJsonString( token );
    root["dir"] = cfs::utils::toJsonString( info.name );
    root["created"] = info.created;
    root["files"] = filesJson( info.files );

    resp.setJson( boost::json::serialize( root ) );
}

void App::handleAdd( const Request &req, Response &resp ) {
    boost::json::object body;
    if ( !cfs::utils::parseJsonObject( req.body, body ) ) {
        fail( resp, 400, "Bad Request", "请求体格式错误" );
        return;
    }

    std::string token = cfs::utils::jsonStringField( body, "token" );
    std::string target = cfs::utils::jsonStringField( body, "target" );
    std::string path = cfs::utils::jsonStringField( body, "path" );
    if ( token.empty() ) {
        fail( resp, 401, "Unauthorized", "缺少会话令牌" );
        return;
    }
    if ( path.empty() ) {
        fail( resp, 400, "Bad Request", "路径不能为空" );
        return;
    }

    Session session;
    if ( !m_sessions.get( token, session ) ) {
        fail( resp, 401, "Unauthorized", "会话已失效，请重新输入密码打开目录" );
        return;
    }

    std::string name = cfs::utils::toUtf8Path( path ).filename().u8string();
    if ( name.empty() ) {
        name = path;
    }
    std::string title = "添加 " + name + " 到 " + ( target.empty() ? "根目录" : target );

    std::string id = m_queue.submitAdd( session.dir, session.password, target, cfs::utils::toUtf8Path( path ), title );
    if ( id.empty() ) {
        fail( resp, 500, "Internal Server Error", "加入任务队列失败" );
        return;
    }

    LOG_INFO << "已创建添加任务: " + id + ", " + title;

    boost::json::object root;
    root["ok"] = true;
    root["id"] = cfs::utils::toJsonString( id );
    root["state"] = "queued";
    resp.setStatus( 202, "Accepted" );
    resp.setJson( boost::json::serialize( root ) );
}

void App::handleDelete( const Request &req, Response &resp ) {
    boost::json::object body;
    if ( !cfs::utils::parseJsonObject( req.body, body ) ) {
        fail( resp, 400, "Bad Request", "请求体格式错误" );
        return;
    }

    std::string token = cfs::utils::jsonStringField( body, "token" );
    std::string path = cfs::utils::jsonStringField( body, "path" );
    if ( token.empty() ) {
        fail( resp, 401, "Unauthorized", "缺少会话令牌" );
        return;
    }
    if ( path.empty() ) {
        fail( resp, 400, "Bad Request", "路径不能为空" );
        return;
    }

    Session session;
    if ( !m_sessions.get( token, session ) ) {
        fail( resp, 401, "Unauthorized", "会话已失效，请重新输入密码打开目录" );
        return;
    }

    std::string title = "删除 " + path;

    std::string id = m_queue.submitRemove( session.dir, session.password, path, title );
    if ( id.empty() ) {
        fail( resp, 500, "Internal Server Error", "加入任务队列失败" );
        return;
    }

    LOG_INFO << "已创建删除任务: " + id + ", " + title;

    boost::json::object root;
    root["ok"] = true;
    root["id"] = cfs::utils::toJsonString( id );
    root["state"] = "queued";
    resp.setStatus( 202, "Accepted" );
    resp.setJson( boost::json::serialize( root ) );
}

void App::handleExport( const Request &req, Response &resp ) {
    boost::json::object body;
    if ( !cfs::utils::parseJsonObject( req.body, body ) ) {
        fail( resp, 400, "Bad Request", "请求体格式错误" );
        return;
    }

    std::string token = cfs::utils::jsonStringField( body, "token" );
    std::string path = cfs::utils::jsonStringField( body, "path" );
    if ( token.empty() ) {
        fail( resp, 401, "Unauthorized", "缺少会话令牌" );
        return;
    }

    Session session;
    if ( !m_sessions.get( token, session ) ) {
        fail( resp, 401, "Unauthorized", "会话已失效，请重新输入密码打开目录" );
        return;
    }

    std::string prefix = path.empty() ? std::string() : path + "/";
    bool matched = false;
    for ( const auto &[id, entry] : session.files ) {
        if ( path.empty() || entry.path == path ||
             entry.path.compare( 0, prefix.size(), prefix ) == 0 ) {
            matched = true;
            break;
        }
    }
    if ( !matched ) {
        fail( resp, 404, "Not Found", "目录中没有可导出的文件" );
        return;
    }

    fs::path base = m_outputDir;
    std::string destField = cfs::utils::jsonStringField( body, "dest" );
    if ( !destField.empty() ) {
        fs::path candidate = cfs::utils::toUtf8Path( destField );
        if ( !candidate.is_absolute() ) {
            fail( resp, 400, "Bad Request", "导出目录必须是绝对路径" );
            return;
        }

        std::error_code ec;
        fs::create_directories( candidate, ec );
        if ( !fs::is_directory( candidate ) ) {
            fail( resp, 400, "Bad Request", "导出目录不可用: " + destField );
            return;
        }
        base = candidate;
    }

    fs::path destRoot = base / cfs::utils::toUtf8Path( session.dir );
    std::string title = "导出 " + ( path.empty() ? session.dir : path ) + " 到 " + destRoot.u8string();

    std::string id = m_queue.submitExport( session.dir, session.password, path, destRoot, title );
    if ( id.empty() ) {
        fail( resp, 500, "Internal Server Error", "加入任务队列失败" );
        return;
    }

    LOG_INFO << "已创建导出任务: " + id + ", " + title;

    boost::json::object root;
    root["ok"] = true;
    root["id"] = cfs::utils::toJsonString( id );
    root["state"] = "queued";
    root["dest"] = cfs::utils::toJsonString( destRoot.u8string() );
    resp.setStatus( 202, "Accepted" );
    resp.setJson( boost::json::serialize( root ) );
}

void App::handleFiles( const Request &req, Response &resp ) {
    auto tokenIt = req.params.find( "token" );
    if ( tokenIt == req.params.end() ) {
        fail( resp, 400, "Bad Request", "缺少会话令牌" );
        return;
    }

    Session session;
    if ( !m_sessions.get( tokenIt->second, session ) ) {
        fail( resp, 401, "Unauthorized", "会话已失效，请重新输入密码打开目录" );
        return;
    }

    std::vector<cryptostore::FileEntry> files;
    files.reserve( session.files.size() );
    for ( const auto &[id, entry] : session.files ) {
        files.push_back( entry );
    }

    boost::json::object root;
    root["ok"] = true;
    root["dir"] = cfs::utils::toJsonString( session.dir );
    root["files"] = filesJson( files );

    LOG_DEBUG << "返回文件列表, 目录: " + session.dir + ", 文件数: " + std::to_string( files.size() );
    resp.setJson( boost::json::serialize( root ) );
}

void App::handleFile( const Request &req, Response &resp ) {
    auto tokenIt = req.params.find( "token" );
    if ( tokenIt == req.params.end() ) {
        fail( resp, 400, "Bad Request", "缺少会话令牌" );
        return;
    }

    Session session;
    if ( !m_sessions.get( tokenIt->second, session ) ) {
        fail( resp, 401, "Unauthorized", "会话已失效，请重新输入密码打开目录" );
        return;
    }

    auto idIt = req.params.find( "id" );
    int id = ( idIt != req.params.end() ) ? std::atoi( idIt->second.c_str() ) : 0;

    auto entryIt = session.files.find( id );
    if ( entryIt == session.files.end() ) {
        fail( resp, 404, "Not Found", "文件不存在" );
        return;
    }
    serveEntry( req, resp, session, entryIt->second );
}

void App::handleFilePath( const Request &req, Response &resp ) {
    std::string token;
    std::string path;
    if ( req.pathMatches.size() > 2 ) {
        token = cfs::utils::urlDecode( req.pathMatches[1].str() );
        path = cfs::utils::urlDecode( req.pathMatches[2].str() );
    }

    if ( token.empty() ) {
        fail( resp, 400, "Bad Request", "缺少会话令牌" );
        return;
    }

    Session session;
    if ( !m_sessions.get( token, session ) ) {
        fail( resp, 401, "Unauthorized", "会话已失效，请重新输入密码打开目录" );
        return;
    }

    if ( path.empty() ) {
        fail( resp, 400, "Bad Request", "路径不能为空" );
        return;
    }

    const cryptostore::FileEntry *entry = nullptr;
    for ( const auto &[id, item] : session.files ) {
        if ( item.path == path ) {
            entry = &item;
            break;
        }
    }
    if ( entry == nullptr ) {
        fail( resp, 404, "Not Found", "文件不存在: " + path );
        return;
    }

    LOG_DEBUG << "按路径读取文件: " + path;
    serveEntry( req, resp, session, *entry );
}

#ifdef HTTP_ENABLE_PROXY
void App::handleProxy( const Request &req, Response &resp ) {
    auto tokenIt = req.params.find( "token" );
    if ( tokenIt == req.params.end() || tokenIt->second.empty() ) {
        fail( resp, 400, "Bad Request", "缺少会话令牌" );
        return;
    }

    Session session;
    if ( !m_sessions.get( tokenIt->second, session ) ) {
        fail( resp, 401, "Unauthorized", "会话已失效，请重新输入密码打开目录" );
        return;
    }

    auto urlIt = req.params.find( "url" );
    if ( urlIt == req.params.end() || urlIt->second.empty() ) {
        fail( resp, 400, "Bad Request", "缺少目标地址参数 url" );
        return;
    }

    const std::string url = urlIt->second;
    http::HttpClient::ParsedUrl parsed = http::HttpClient::parseUrl( url );
    if ( parsed.host.empty() || ( parsed.scheme != "http" && parsed.scheme != "https" ) ) {
        fail( resp, 400, "Bad Request", "仅支持 http/https 地址: " + url );
        return;
    }

    std::string resolveError;
    if ( !resolveProxyTarget( parsed.host, parsed.port, resolveError ) ) {
        fail( resp, 403, "Forbidden", resolveError );
        return;
    }

    std::string method = "GET";
    auto methodIt = req.params.find( "method" );
    if ( methodIt != req.params.end() && !methodIt->second.empty() ) {
        method = methodIt->second;
    }
    for ( auto &c : method ) {
        c = static_cast<char>( std::toupper( static_cast<unsigned char>( c ) ) );
    }

    const boost::beast::http::verb verb = boost::beast::http::string_to_verb( method );
    if ( verb == boost::beast::http::verb::unknown || verb == boost::beast::http::verb::connect ||
         verb == boost::beast::http::verb::trace ) {
        fail( resp, 400, "Bad Request", "不支持的请求方法: " + method );
        return;
    }

    int timeoutMs = kProxyDefaultTimeoutMs;
    auto timeoutIt = req.params.find( "timeout" );
    if ( timeoutIt != req.params.end() && !timeoutIt->second.empty() ) {
        int value = std::atoi( timeoutIt->second.c_str() );
        if ( value > 0 ) {
            timeoutMs = std::min( std::max( value, kProxyMinTimeoutMs ), kProxyMaxTimeoutMs );
        }
    }

    http::HttpClient::RequestOptions options;
    options.timeout = std::chrono::milliseconds( timeoutMs );
    options.maxBodyBytes = kProxyMaxBodyBytes;

    if ( verb != boost::beast::http::verb::get && verb != boost::beast::http::verb::head ) {
        options.body = req.body;
    }

    const std::string contentType = cfs::utils::findHeader( req.headers, "Content-Type" );
    if ( !contentType.empty() ) {
        options.headers["Content-Type"] = contentType;
    }

    const std::string accept = cfs::utils::findHeader( req.headers, "Accept" );
    if ( !accept.empty() ) {
        options.headers["Accept"] = accept;
    }

    const std::string acceptLanguage = cfs::utils::findHeader( req.headers, "Accept-Language" );
    if ( !acceptLanguage.empty() ) {
        options.headers["Accept-Language"] = acceptLanguage;
    }

    LOG_INFO << "代理请求: " + method + " " + url;

    http::HttpClient client;
    http::HttpClient::Response result = client.requestSync( verb, url, options );

    if ( result.statusCode == 0 || result.statusCode == 501 ) {
        if ( result.reason == "Request Timeout" ) {
            fail( resp, 504, "Gateway Timeout", "上游请求超时（" + std::to_string( timeoutMs ) + "ms）" );
        } else if ( result.reason == "Response Too Large" ) {
            fail( resp, 502, "Bad Gateway", "上游响应超过 32MB 限制" );
        } else {
            fail( resp, 502, "Bad Gateway",
                  "上游请求失败: " + ( result.reason.empty() ? url : result.reason ) );
        }
        return;
    }

    std::string reason = result.reason;
    for ( auto &c : reason ) {
        if ( c == '\r' || c == '\n' ) {
            c = ' ';
        }
    }
    if ( reason.empty() ) {
        reason = "OK";
    }

    resp.setStatus( result.statusCode, reason );
    resp.body = std::move( result.body );
    for ( const auto &[name, value] : result.headers ) {
        if ( isForwardedHeader( name ) ) {
            resp.headers[name] = value;
        }
    }

    LOG_DEBUG << "代理响应: " + std::to_string( result.statusCode ) + ", " +
                     std::to_string( resp.body.size() ) + " 字节";
}
#endif

void App::serveEntry( const Request &req, Response &resp, const Session &session,
                      const cryptostore::FileEntry &entry ) {
    std::uint64_t offset = 0;
    std::uint64_t length = entry.size;
    cfs::utils::RangeKind range = cfs::utils::parseRange(
        cfs::utils::findHeader( req.headers, "Range" ), entry.size, offset, length );

    LOG_DEBUG << "读取文件: " + entry.path + ", 偏移: " + std::to_string( offset ) +
                     ", 长度: " + std::to_string( length );

    if ( range == cfs::utils::RangeKind::Unsatisfiable ) {
        resp.setStatus( 416, "Range Not Satisfiable" );
        resp.setText( "请求的字节范围无效" );
        resp.headers["Accept-Ranges"] = "bytes";
        resp.headers["Content-Range"] = "bytes */" + std::to_string( entry.size );
        return;
    }

    std::string error;
    std::shared_ptr<cryptostore::FileStream> stream =
        m_store.openStream( session.dir, entry, session.password, offset, length, error );
    if ( !stream ) {
        fail( resp, 500, "Internal Server Error", error );
        return;
    }

    bool download = req.params.count( "download" ) > 0 && req.params.at( "download" ) == "1";
    std::string contentType = HttpServer::contentType( cfs::utils::toUtf8Path( entry.path ) );
    bool isHtml = contentType.compare( 0, 9, "text/html" ) == 0;

    resp.setStream( length, [stream]( std::string &chunk, std::size_t maxSize ) {
        return stream->read( chunk, maxSize );
    } );
    resp.headers["Content-Type"] = contentType;
    resp.headers["Content-Disposition"] = cfs::utils::contentDisposition( download, entry.path );
    resp.headers["X-Content-Type-Options"] = "nosniff";
    resp.headers["Accept-Ranges"] = "bytes";
    if ( !download && !isHtml ) {
        resp.headers["Content-Security-Policy"] = "sandbox";
    }

    if ( range == cfs::utils::RangeKind::Satisfiable ) {
        resp.setStatus( 206, "Partial Content" );
        resp.headers["Content-Range"] = "bytes " + std::to_string( offset ) + "-" +
                                        std::to_string( offset + length - 1 ) + "/" +
                                        std::to_string( entry.size );
    }
}

bool App::serveResource( Response &resp, const std::string &resName ) {
    std::string content;
    if ( !cfs::utils::loadResource( resName, content ) ) {
        return false;
    }
    resp.setStatus( 200, "OK" );
    resp.body = std::move( content );
    resp.headers["Content-Type"] = HttpServer::contentType( cfs::utils::toUtf8Path( resName ) );
    resp.headers["Cache-Control"] = "no-cache";
    return true;
}

void App::redirectPage( Response &resp, const std::string &path ) {
    std::string html = "<html>"
                       "<head> <title>重定向页</title> </head>"
                       "<body> <script>";
    html += "var params = window.location.search; window.location.replace('" + path + "' + params);";
    html += "</script> </body>"
            "</html>";
    resp.setHtml( html );
}

void App::handleStatic( const Request &req, Response &resp ) {
    std::string path = cfs::utils::urlDecode( req.target );
    std::string userAgent = cfs::utils::findHeader( req.headers, "User-Agent" );
    std::string prefix = std::string( RESOURCE_PREFIX ) +
                         ( isMobileUserAgent( userAgent ) ? "/mobile" : "/pc" );

    LOG_DEBUG << "静态资源请求: " + path + ", 资源前缀: " + prefix;

    if ( serveResource( resp, prefix + path ) ) {
        return;
    }

    if ( path.find( '.' ) == std::string::npos ) {
        std::string base = path;
        while ( base.size() > 0 && base.back() == '/' )
            base.pop_back();

        if ( cfs::utils::resourceExists( prefix + base + "/index.html" ) ) {
            redirectPage( resp, base + "/index.html" );
            return;
        }
        if ( cfs::utils::resourceExists( prefix + base + ".html" ) ) {
            redirectPage( resp, base + ".html" );
            return;
        }
    }

    if ( serveResource( resp, std::string( RESOURCE_PREFIX ) + "/common" + path ) ) {
        return;
    }

    resp.setStatus( 404, "Not Found" );
}