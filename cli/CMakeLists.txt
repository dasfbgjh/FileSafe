cmake_minimum_required(VERSION 3.10)
project(FileSafeCli)

if(NOT ANDROID)
    add_executable(FileSafe ${APPINFO_SRC} main.cpp)
    target_link_libraries(FileSafe PRIVATE FileSafeCore)
    target_compile_definitions(FileSafe PRIVATE -DWIN32_LEAN_AND_MEAN)
    target_link_options(FileSafe PRIVATE
        -static-libstdc++ -static-libgcc -static
    )

    if(CMAKE_BUILD_TYPE STREQUAL "Debug")
        set(ANDROID_BUILD_TYPE "assembleDebug")
        set(ANDROID_OUTPUT_PATH "${CMAKE_CURRENT_SOURCE_DIR}/../android/app/build/outputs/apk/debug/app-debug.apk")
    else()
        set(ANDROID_BUILD_TYPE "assembleRelease")
        set(ANDROID_OUTPUT_PATH "${CMAKE_CURRENT_SOURCE_DIR}/../android/app/build/outputs/apk/release/app-release.apk")
    endif()

    if(WIN32)
        set(ANDROID_BUILD_SCRIPT "gradlew.bat")
    else()
        set(ANDROID_BUILD_SCRIPT "gradlew")
    endif()

    add_custom_target(android_build
        WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR}/../android
        COMMENT "Building Android ${ANDROID_BUILD_TYPE}"
        COMMAND ./${ANDROID_BUILD_SCRIPT} ${ANDROID_BUILD_TYPE}
        COMMAND echo copy ${ANDROID_OUTPUT_PATH} to ${CMAKE_RUNTIME_OUTPUT_DIRECTORY}
        COMMAND ${CMAKE_COMMAND} -E copy ${ANDROID_OUTPUT_PATH} ${CMAKE_RUNTIME_OUTPUT_DIRECTORY}
    )
    add_custom_target(android_clean
        WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR}/../android
        COMMAND ./${ANDROID_BUILD_SCRIPT} clean
    )
endif()
