cmake_minimum_required(VERSION 3.22)

project(filesafe_jni LANGUAGES CXX)

# 主工程根目录(FileSafe/CMakeLists.txt 所在目录)
# 当前路径为 FileSafe/android/app/cpp, 需上溯 3 级
set(FILESAFE_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/../../..")
get_filename_component(FILESAFE_ROOT "${FILESAFE_ROOT}" ABSOLUTE)

# AGP 会传入 CMAKE_ANDROID_NDK, 据此推导 SDK 根目录以定位 OpenSSL 预编译库
if(NOT FILESAFE_OPENSSL_ROOT AND CMAKE_ANDROID_NDK)
    get_filename_component(FILESAFE_SDK_ROOT "${CMAKE_ANDROID_NDK}/../.." ABSOLUTE)
    set(FILESAFE_OPENSSL_ROOT "${FILESAFE_SDK_ROOT}/android_openssl/static" CACHE PATH "" FORCE)
endif()

set(FILESAFE_RESOURCE_HEADER "${FILESAFE_ROOT}/resource/output/FileSafeCore/data.h" CACHE FILEPATH "" FORCE)

if(NOT EXISTS "${FILESAFE_RESOURCE_HEADER}")
    message(FATAL_ERROR
        "缺少预生成资源头文件: ${FILESAFE_RESOURCE_HEADER}\n"
        "请在工程根目录执行:\n"
        "  cd android && ./gradlew :app:generateResources")
endif()

add_subdirectory("${FILESAFE_ROOT}" "${CMAKE_BINARY_DIR}/filesafe")

# JNI 桥: 生成 libfilesafe.so 供 Android 应用加载
add_library(FileSafeJni SHARED JniBridge.cpp)
target_link_libraries(FileSafeJni PRIVATE FileSafeCore log)
target_link_options(FileSafeJni PRIVATE -Wl,--no-undefined)
set_target_properties(FileSafeJni PROPERTIES OUTPUT_NAME filesafe)