#include <android/native_activity.h>
#include <android/log.h>
#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>

static void (*devices)(void);
static void (*point)(float, float, int);
static void (*touch)(int, float, float, float, float);

// Only the private slot committed by the installer can be launched.
void ANativeActivity_onCreate(ANativeActivity *activity, void *saved, size_t size) {
    const char *root = getenv("RAC_ANDROID_ROOT");
    char path[1024];
    if (!root || snprintf(path, sizeof(path), "%s/game.so", root) >= (int)sizeof(path)) {
        ANativeActivity_finish(activity);
        return;
    }
    void *lib = dlopen(path, RTLD_NOW | RTLD_LOCAL);
    ANativeActivity_createFunc *start = lib ? dlsym(lib, "ANativeActivity_onCreate") : NULL;
    if (!start) {
        const char *why = dlerror();
        if (!why) why = "Missing NativeActivity entry point";
        __android_log_print(ANDROID_LOG_ERROR, "RacBoot", "%s", why);
        // NativeActivity finishes normally on a load error, which is not
        // reported as a crash by ActivityManager.
        snprintf(path, sizeof(path), "%s/boot.err", root);
        FILE *log = fopen(path, "w");
        if (log) {
            fprintf(log, "%s\n", why);
            fclose(log);
        }
        ANativeActivity_finish(activity);
        return;
    }
    touch = dlsym(lib, "rac_touch");
    point = dlsym(lib, "rac_menu_touch");
    devices = dlsym(lib, "rac_devices_changed");
    void (*https)(JNIEnv*, jclass) = dlsym(lib, "rac_android_https");
    if (https) {
        JNIEnv *env = activity->env;
        jclass cls = (*env)->GetObjectClass(env, activity->clazz);
        if (cls) https(env, cls);
        if ((*env)->ExceptionCheck(env)) (*env)->ExceptionClear(env);
    }
    start(activity, saved, size);
}

#include <jni.h>
JNIEXPORT void JNICALL Java_it_racnative_launcher_TouchPad_send(
        JNIEnv *env, jclass type, jint bits, jfloat lx, jfloat ly, jfloat rx, jfloat ry) {
    if (touch) touch(bits, lx, ly, rx, ry);
}


JNIEXPORT void JNICALL Java_it_racnative_launcher_TouchPad_point(
        JNIEnv *env, jclass type, jfloat x, jfloat y, jint action) {
    if (point) point(x, y, action);
}

JNIEXPORT void JNICALL Java_it_racnative_launcher_Game_devicesChanged(JNIEnv *env, jclass type) {
    if (devices) devices();
}
