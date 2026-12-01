#ifndef APP_APP_H
#define APP_APP_H

#include "EncryptQueue.h"
#include "SessionStore.h"
#include "CryptoStore.h"
#include "http/HttpServer.h"

#include <atomic>
#include <filesystem>
#include <string>
#include <thread>

class App {
public:
    App( const std::filesystem::path &dataDir, const std::filesystem::path &outputDir );

    ~App();

    App( const App & ) = delete;
    App &operator=( const App & ) = delete;
    App( App && ) = delete;
    App &operator=( App && ) = delete;

    bool start( unsigned short port, const std::string &host = "127.0.0.1" );

    void stop();

    void wait();

    bool running() const;

    unsigned short port() const;

private:
    using HttpServer = http::HttpServer;
    using Request = http::HttpServer::Request;
    using Response = http::HttpServer::Response;

    void fail( Response &resp, int code, const std::string &reason, const std::string &message );
    void registerRoutes();

    void handleStores( const http::HttpServer::Request &req, http::HttpServer::Response &resp );
    void handleEncrypt( const http::HttpServer::Request &req, http::HttpServer::Response &resp );
    void handleTasks( const http::HttpServer::Request &req, http::HttpServer::Response &resp );
    void handleOpen( const http::HttpServer::Request &req, http::HttpServer::Response &resp );
    void handleAdd( const http::HttpServer::Request &req, http::HttpServer::Response &resp );
    void handleDelete( const http::HttpServer::Request &req, http::HttpServer::Response &resp );
    void handleExport( const http::HttpServer::Request &req, http::HttpServer::Response &resp );
    void handleFiles( const http::HttpServer::Request &req, http::HttpServer::Response &resp );
    void handleFile( const http::HttpServer::Request &req, http::HttpServer::Response &resp );
    void handleStatic( const http::HttpServer::Request &req, http::HttpServer::Response &resp );

    bool serveResource( http::HttpServer::Response &resp, const std::string &resName );
    void redirectPage( http::HttpServer::Response &resp, const std::string &path );

    static constexpr const char *RESOURCE_PREFIX = "/html";

    std::filesystem::path m_dataDir;
    std::filesystem::path m_outputDir;
    cryptostore::Store m_store;
    SessionStore m_sessions;
    EncryptQueue m_queue;
    http::HttpServer m_server;
    std::thread m_ioThread;
    std::atomic<bool> m_running{ false };
};

#endif // APP_APP_H