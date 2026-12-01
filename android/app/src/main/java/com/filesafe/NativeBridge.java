package com.filesafe;

public final class NativeBridge {

    static {
        System.loadLibrary( "filesafe" );
    }

    private NativeBridge() {
    }

    public static native boolean start( String dataDir, String outputDir, String host, int port );

    public static native void stop();

    public static native boolean isRunning();

    public static native int getPort();

    public static native void setLogLevel( int level );
}