cmake_minimum_required(VERSION 3.10)
project(FileSafe
    VERSION 1.0.3
    DESCRIPTION "a file crypto tool"
    LANGUAGES CXX
    HOMEPAGE_URL "https://github.com/dasfbgjh/FileSafe"
)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

if(NOT ANDROID)
    set(CMAKE_RUNTIME_OUTPUT_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR}/bin)
endif()

if(ANDROID)
    # Android 交叉编译: Boost 仅使用头文件(asio/beast/json 均为头文件库)
    set(FILESAFE_BOOST_INCLUDE_DIR "" CACHE PATH "Boost 头文件目录(Android 交叉编译使用)")

    if(NOT FILESAFE_BOOST_INCLUDE_DIR)
        if(DEFINED ENV{BOOST_ROOT})
            set(FILESAFE_BOOST_INCLUDE_DIR "$ENV{BOOST_ROOT}/include")
        elseif(EXISTS "C:/msys64/mingw64/include/boost/asio.hpp")
            set(FILESAFE_BOOST_INCLUDE_DIR "C:/msys64/mingw64/include")
        endif()
    endif()

    if(NOT EXISTS "${FILESAFE_BOOST_INCLUDE_DIR}/boost/asio.hpp")
        message(FATAL_ERROR "找不到 Boost 头文件, 请用 -DFILESAFE_BOOST_INCLUDE_DIR=<path> 指定")
    endif()

    # Android 交叉编译: OpenSSL 使用 android_openssl 预编译静态库
    set(FILESAFE_OPENSSL_ROOT "$ENV{ANDROID_HOME}/android_openssl/static" CACHE PATH "OpenSSL 预编译根目录(含 include 与 lib/<abi>)")

    # Android ABI → android_openssl 预编译目录名
    # android_openssl 使用短名(arm/arm64), 与 Gradle 的 ABI 名(armeabi-v7a/arm64-v8a)不一致,
    # 未列出的 ABI 直接按同名目录查找
    set(FILESAFE_OSSL_ABI_MAP
        "armeabi-v7a=arm"
        "arm64-v8a=arm64"
        "x86=x86"
        "x86_64=x86_64"
    )

    set(FILESAFE_OSSL_ABI "${ANDROID_ABI}")

    foreach(abiPair IN LISTS FILESAFE_OSSL_ABI_MAP)
        string(REPLACE "=" ";" abiPairParts "${abiPair}")
        list(GET abiPairParts 0 gradleAbi)
        list(GET abiPairParts 1 osslAbi)

        if(ANDROID_ABI STREQUAL gradleAbi)
            set(FILESAFE_OSSL_ABI "${osslAbi}")
            break()
        endif()
    endforeach()

    if(NOT EXISTS "${FILESAFE_OPENSSL_ROOT}/lib/${FILESAFE_OSSL_ABI}/libcrypto.a")
        message(FATAL_ERROR "找不到 OpenSSL 静态库: ${FILESAFE_OPENSSL_ROOT}/lib/${FILESAFE_OSSL_ABI}")
    endif()

    add_library(OpenSSL::Crypto UNKNOWN IMPORTED)
    set_target_properties(OpenSSL::Crypto PROPERTIES
        IMPORTED_LOCATION "${FILESAFE_OPENSSL_ROOT}/lib/${FILESAFE_OSSL_ABI}/libcrypto.a"
        INTERFACE_INCLUDE_DIRECTORIES "${FILESAFE_OPENSSL_ROOT}/include"
    )
    add_library(OpenSSL::SSL UNKNOWN IMPORTED)
    set_target_properties(OpenSSL::SSL PROPERTIES
        IMPORTED_LOCATION "${FILESAFE_OPENSSL_ROOT}/lib/${FILESAFE_OSSL_ABI}/libssl.a"
        INTERFACE_INCLUDE_DIRECTORIES "${FILESAFE_OPENSSL_ROOT}/include"
        INTERFACE_LINK_LIBRARIES OpenSSL::Crypto
    )
else()
    find_package(Boost REQUIRED CONFIG COMPONENTS
        asio
        filesystem
        regex
        json
        beast
    )

    set(OPENSSL_USE_STATIC_LIBS ON)
    find_package(OpenSSL REQUIRED CONFIG COMPONENTS SSL Crypto)
endif()

set(RESOURCE_NAME_PREIFX ${PROJECT_NAME})
set(RESOURCE_PATH ${CMAKE_CURRENT_LIST_DIR}/static)
add_subdirectory(${CMAKE_CURRENT_LIST_DIR}/resource)

if(WIN32 AND CMAKE_BUILD_TYPE STREQUAL "Debug")
    add_definitions(-DRESOURCE_PATH="${RESOURCE_PATH}")
endif()

include(${CMAKE_CURRENT_SOURCE_DIR}/appInfo/AppInfo.cmake)

# =====================================================
# 核心静态库
add_library(FileSafeCore STATIC
    src/App.cpp
    src/FileSafeService.cpp
    src/Utils.cpp
    src/SessionStore.cpp
    src/EncryptQueue.cpp
    src/CryptoFile.cpp
    src/CryptoStore.cpp
    src/http/HttpServer.cpp

    # src/http/HttpClient.cpp
)
target_include_directories(FileSafeCore PUBLIC
    ${CMAKE_CURRENT_SOURCE_DIR}/src
)
target_compile_definitions(FileSafeCore PUBLIC
    -DCMAKE_SOURCE_DIR="${CMAKE_CURRENT_SOURCE_DIR}"
    -DHTTP_ENABLE_SSL
)
target_link_libraries(FileSafeCore PUBLIC
    ${RESOURCE_NAME_PREIFX}_resource

    OpenSSL::SSL
    OpenSSL::Crypto
)

if(ANDROID)
    # 用 -idirafter 而非普通 -I: Boost 头文件目录同时含 Windows CRT 头,
    # 放到系统头之后可避免遮蔽 NDK sysroot 的 time.h 等
    target_compile_options(FileSafeCore PUBLIC -idirafter "${FILESAFE_BOOST_INCLUDE_DIR}")

    # Boost.JSON 无预编译库, 采用 header-only 方式在单一 TU 内实例化
    target_sources(FileSafeCore PRIVATE src/platform/BoostJsonHeaderOnly.cpp)
    target_compile_definitions(FileSafeCore PRIVATE -DFILESAFE_BOOST_JSON_HEADER_ONLY)
    set_target_properties(FileSafeCore PROPERTIES POSITION_INDEPENDENT_CODE ON)
else()
    target_link_libraries(FileSafeCore PUBLIC
        Boost::asio
        Boost::filesystem
        Boost::regex
        Boost::json
        Boost::beast
    )

    if(WIN32)
        target_compile_definitions(FileSafeCore PUBLIC -DWIN32_LEAN_AND_MEAN)
        target_link_libraries(FileSafeCore PUBLIC ws2_32 mswsock)
    endif()
endif()

# =====================================================
# 可执行入口（命令行启动，链接核心静态库）
if(NOT ANDROID)
    add_executable(FileSafe ${APPINFO_SRC} src/main.cpp)
    target_link_libraries(FileSafe PRIVATE FileSafeCore)
    target_link_options(FileSafe PRIVATE
        -static-libstdc++ -static-libgcc -static
    )
    target_compile_options(FileSafe PRIVATE
        $<$<CONFIG:Debug>:-Og>
    )
endif()