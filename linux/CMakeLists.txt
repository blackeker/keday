cmake_minimum_required(VERSION 3.16)
project(SoraMateLinux VERSION 4.1.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

find_package(PkgConfig REQUIRED)
find_package(Threads REQUIRED)

pkg_check_modules(GTK3 REQUIRED gtk+-3.0)

pkg_check_modules(WEBKIT webkit2gtk-4.1)
if(NOT WEBKIT_FOUND)
  pkg_check_modules(WEBKIT REQUIRED webkit2gtk-4.0)
endif()

pkg_check_modules(APPINDICATOR ayatana-appindicator3-0.1)
if(NOT APPINDICATOR_FOUND)
  pkg_check_modules(APPINDICATOR appindicator3-0.1)
endif()

add_executable(SoraMate main.cpp)

target_include_directories(SoraMate PRIVATE
  ${GTK3_INCLUDE_DIRS}
  ${WEBKIT_INCLUDE_DIRS}
)

target_compile_options(SoraMate PRIVATE
  -O2 -Wall -Wextra -Wno-unused-parameter
  ${GTK3_CFLAGS_OTHER}
  ${WEBKIT_CFLAGS_OTHER}
)

target_link_libraries(SoraMate PRIVATE
  ${GTK3_LIBRARIES}
  ${WEBKIT_LIBRARIES}
  Threads::Threads
)

if(APPINDICATOR_FOUND)
  target_compile_definitions(SoraMate PRIVATE HAVE_APPINDICATOR=1)
  target_include_directories(SoraMate PRIVATE ${APPINDICATOR_INCLUDE_DIRS})
  target_link_libraries(SoraMate PRIVATE ${APPINDICATOR_LIBRARIES})
endif()
