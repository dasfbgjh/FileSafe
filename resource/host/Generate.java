import java.io.BufferedWriter;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.stream.Stream;

/**
 * 将目录下的静态资源打包为 C++ 头文件（generate.cpp / generate.py 的 Java 版本）。
 *
 * 用法:
 *   java Generate.java --input-dir &lt;资源目录&gt; --output &lt;data.h 路径&gt;
 *
 * 生成逻辑:
 *   - 递归遍历资源目录, 按相对路径排序
 *   - 所有数据统一输出为 unsigned char 数组, 逐字节读取
 *   - 生成 RES_Resource 结构体与 RES_Data 资源表
 */
public final class Generate {

    private static final int CHUNK_SIZE = 8192;

    private static final String USAGE =
            "Usage: java Generate.java --input-dir <dir> --output <data.h path>";

    /** 待打包的文件信息。 */
    private static final class FileInfo {
        final Path path;
        final String name;
        final long size;
        String arrayName;

        FileInfo(Path path, String name, long size) {
            this.path = path;
            this.name = name;
            this.size = size;
        }
    }

    /** 递归收集文件, 按资源名排序后分配数组名。 */
    private static List<FileInfo> collectFiles(Path inputDir) throws IOException {
        List<FileInfo> files = new ArrayList<>();
        try (Stream<Path> stream = Files.walk(inputDir)) {
            stream.filter(Files::isRegularFile).forEach(path -> {
                String relative = inputDir.relativize(path).toString().replace('\\', '/');
                try {
                    files.add(new FileInfo(path, "/" + relative, Files.size(path)));
                } catch (IOException ignored) {
                    // 无法读取大小的文件在生成阶段会被跳过
                }
            });
        }

        files.sort(Comparator.comparing(file -> file.name));
        for (int index = 0; index < files.size(); index++) {
            files.get(index).arrayName = "D" + index;
        }
        return files;
    }

    /** 输出单个文件的 C 数组定义, 读取失败返回 false。 */
    private static boolean generateData(FileInfo fileInfo, Writer out) throws IOException {
        try (InputStream source = Files.newInputStream(fileInfo.path)) {
            out.write("static const unsigned char " + fileInfo.arrayName + "[]={");

            byte[] chunk = new byte[CHUNK_SIZE];
            StringBuilder builder = new StringBuilder(CHUNK_SIZE * 4);
            boolean first = true;

            while (true) {
                int read = source.read(chunk);
                if (read <= 0) {
                    break;
                }

                for (int offset = 0; offset < read; offset++) {
                    if (!first) {
                        builder.append(',');
                    } else {
                        first = false;
                    }
                    builder.append(chunk[offset] & 0xFF);
                }

                out.write(builder.toString());
                builder.setLength(0);
            }

            out.write("};\n");
        } catch (IOException error) {
            System.err.println("Warning: Cannot read file: " + fileInfo.path + " (" + error.getMessage() + ")");
            return false;
        }
        return true;
    }

    /** 生成资源头文件, 成功返回 true。 */
    private static boolean generateResourceHeader(Path inputDir, Path outputPath) throws IOException {
        if (!Files.isDirectory(inputDir)) {
            System.err.println("Error: Input directory does not exist: " + inputDir);
            return false;
        }

        List<FileInfo> files = collectFiles(inputDir);

        Files.createDirectories(outputPath.toAbsolutePath().getParent());
        Writer out = new BufferedWriter(
                new OutputStreamWriter(Files.newOutputStream(outputPath), StandardCharsets.UTF_8),
                1 << 20);

        String guardName = buildGuardName(outputPath.getFileName().toString());

        try {
            out.write("// Generated on: " + new SimpleDateFormat("EEE MMM d HH:mm:ss yyyy", Locale.US).format(new Date()) + "\n\n");
            out.write("#ifndef " + guardName + "\n");
            out.write("#define " + guardName + "\n\n");

            List<FileInfo> generated = new ArrayList<>();
            for (FileInfo fileInfo : files) {
                if (generateData(fileInfo, out)) {
                    generated.add(fileInfo);
                }
            }

            out.write("// ===========================================\n");
            out.write("typedef struct{\n");
            out.write("    const char *name;\n");
            out.write("    const unsigned char * const data;\n");
            out.write("    const int size;\n");
            out.write("}RES_Resource;\n");

            out.write("#define RES_DataSize " + generated.size() + "\n");
            out.write("const RES_Resource RES_Data[RES_DataSize]={\n");

            for (int index = 0; index < generated.size(); index++) {
                FileInfo fileInfo = generated.get(index);
                out.write("    {\"" + fileInfo.name + "\"," + fileInfo.arrayName
                        + "," + fileInfo.size + "}");
                if (index < generated.size() - 1) {
                    out.write(",\n");
                }
            }

            out.write("\n};\n\n");
            out.write("#endif\n");

            System.out.println("Successfully generated: " + outputPath);
            System.out.println("Total files processed: " + generated.size());
        } finally {
            out.close();
        }

        return true;
    }

    /** 头文件保护宏: 扩展名中的点替换为下划线, 其余字符转大写。 */
    private static String buildGuardName(String fileName) {
        StringBuilder builder = new StringBuilder(fileName.length());
        for (int index = 0; index < fileName.length(); index++) {
            char c = fileName.charAt(index);
            builder.append(c == '.' ? '_' : Character.toUpperCase(c));
        }
        return builder.toString();
    }

    public static void main(String[] args) {
        String inputDir = null;
        String output = null;

        for (int index = 0; index < args.length; index++) {
            switch (args[index]) {
                case "--input-dir":
                    if (++index >= args.length) {
                        System.err.println("Error: missing value for --input-dir");
                        System.err.println(USAGE);
                        System.exit(2);
                    }
                    inputDir = args[index];
                    break;
                case "--output":
                    if (++index >= args.length) {
                        System.err.println("Error: missing value for --output");
                        System.err.println(USAGE);
                        System.exit(2);
                    }
                    output = args[index];
                    break;
                case "-h":
                case "--help":
                    System.out.println(USAGE);
                    System.exit(0);
                    break;
                default:
                    System.err.println("Error: unknown argument: " + args[index]);
                    System.err.println(USAGE);
                    System.exit(2);
            }
        }

        if (inputDir == null || output == null) {
            System.err.println(USAGE);
            System.exit(2);
        }

        try {
            System.exit(generateResourceHeader(Paths.get(inputDir), Paths.get(output)) ? 0 : 1);
        } catch (IOException error) {
            System.err.println("Error: " + error.getMessage());
            System.exit(1);
        }
    }
}