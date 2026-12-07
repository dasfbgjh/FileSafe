cmake_minimum_required(VERSION 3.10)
project(FileSafeCli)

if(NOT ANDROID)
    add_executable(FileSafe ${APPINFO_SRC} main.cpp)
    target_link_libraries(FileSafe PRIVATE FileSafeCore)
    target_compile_definitions(FileSafe PRIVATE -DWIN32_LEAN_AND_MEAN)
    target_link_options(FileSafe PRIVATE
        -static-libstdc++ -static-libgcc -static
    )
endif()
