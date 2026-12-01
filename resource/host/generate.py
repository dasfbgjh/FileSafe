#!/usr/bin/env python3
"""将目录下的静态资源打包为 C++ 头文件（generate.cpp / Generate.java 的 Python 版本）。

用法:
    python generate.py --input-dir <资源目录> --output <data.h 路径>

生成逻辑:
    - 递归遍历资源目录, 按相对路径排序
    - 所有数据统一输出为 unsigned char 数组, 逐字节读取
    - 生成 RES_Resource 结构体与 RES_Data 资源表
"""

import os
import sys
from datetime import datetime
from pathlib import Path

CHUNK_SIZE = 8192

USAGE = "Usage: python generate.py --input-dir <dir> --output <data.h path>"

MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun",
          "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

DAYS = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")


def format_generated_time():
    """与 Java 的 EEE MMM d HH:mm:ss yyyy (Locale.US) 格式保持一致。"""
    now = datetime.now()
    return "{} {} {} {}".format(
        DAYS[now.weekday()],
        MONTHS[now.month - 1],
        now.day,
        now.strftime("%H:%M:%S %Y"),
    )


def collect_files(input_dir):
    """递归收集文件, 按资源名排序后分配数组名。"""
    files = []
    for root, dirs, names in os.walk(input_dir):
        dirs.sort()
        for name in sorted(names):
            path = Path(root) / name
            if not path.is_file():
                continue
            relative = os.path.relpath(path, input_dir).replace("\\", "/")
            try:
                size = path.stat().st_size
            except OSError:
                continue
            files.append(
                {
                    "path": path,
                    "name": "/" + relative,
                    "size": size,
                }
            )

    files.sort(key=lambda item: item["name"])
    for index, item in enumerate(files):
        item["array_name"] = "D" + str(index)
    return files


def generate_data(file_info, out):
    """输出单个文件的 C 数组定义, 读取失败返回 False。"""
    try:
        source = open(file_info["path"], "rb")
    except OSError as error:
        print(
            "Warning: Cannot read file: {} ({})".format(file_info["path"], error),
            file=sys.stderr,
        )
        return False

    with source:
        out.write("static const unsigned char {}[]={{".format(file_info["array_name"]))

        first = True
        while True:
            chunk = source.read(CHUNK_SIZE)
            if not chunk:
                break

            parts = []
            for value in chunk:
                if first:
                    first = False
                else:
                    parts.append(",")
                parts.append(str(value))

            out.write("".join(parts))

        out.write("};\n")

    return True


def build_guard_name(file_name):
    """头文件保护宏: 扩展名中的点替换为下划线, 其余字符转大写。"""
    chars = []
    for c in file_name:
        if c == ".":
            chars.append("_")
        else:
            upper = c.upper()
            chars.append(upper if len(upper) == 1 else c)
    return "".join(chars)


def generate_resource_header(input_dir, output_path):
    """生成资源头文件, 成功返回 True。"""
    if not input_dir.is_dir():
        print("Error: Input directory does not exist: {}".format(input_dir), file=sys.stderr)
        return False

    files = collect_files(input_dir)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    guard_name = build_guard_name(output_path.name)

    with open(output_path, "w", encoding="utf-8", newline="\n") as out:
        out.write("// Generated on: " + format_generated_time() + "\n\n")
        out.write("#ifndef " + guard_name + "\n")
        out.write("#define " + guard_name + "\n\n")

        generated = []
        for file_info in files:
            if generate_data(file_info, out):
                generated.append(file_info)

        out.write("// ===========================================\n")
        out.write("typedef struct{\n")
        out.write("    const char *name;\n")
        out.write("    const unsigned char * const data;\n")
        out.write("    const int size;\n")
        out.write("}RES_Resource;\n")

        out.write("#define RES_DataSize " + str(len(generated)) + "\n")
        out.write("const RES_Resource RES_Data[RES_DataSize]={\n")

        for index, file_info in enumerate(generated):
            out.write(
                '    {"%s",%s,%d}'
                % (file_info["name"], file_info["array_name"], file_info["size"])
            )
            if index < len(generated) - 1:
                out.write(",\n")

        out.write("\n};\n\n")
        out.write("#endif\n")

    print("Successfully generated: {}".format(output_path))
    print("Total files processed: {}".format(len(generated)))
    return True


def main(argv):
    input_dir = None
    output = None

    index = 0
    while index < len(argv):
        arg = argv[index]
        if arg == "--input-dir":
            index += 1
            if index >= len(argv):
                print("Error: missing value for --input-dir", file=sys.stderr)
                print(USAGE, file=sys.stderr)
                return 2
            input_dir = argv[index]
        elif arg == "--output":
            index += 1
            if index >= len(argv):
                print("Error: missing value for --output", file=sys.stderr)
                print(USAGE, file=sys.stderr)
                return 2
            output = argv[index]
        elif arg in ("-h", "--help"):
            print(USAGE)
            return 0
        else:
            print("Error: unknown argument: " + arg, file=sys.stderr)
            print(USAGE, file=sys.stderr)
            return 2
        index += 1

    if input_dir is None or output is None:
        print(USAGE, file=sys.stderr)
        return 2

    try:
        return 0 if generate_resource_header(Path(input_dir), Path(output)) else 1
    except OSError as error:
        print("Error: {}".format(error), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))