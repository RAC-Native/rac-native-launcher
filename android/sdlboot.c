// SDLActivity loads this library from the APK. Only the launcher's committed,
// read-only, private slot is eligible as the actual game's entry point.
#include <SDL3/SDL.h>
#include <jni.h>
#include <dlfcn.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

static struct { int buttons, pending; float axis[4]; } sample;
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static SDL_Joystick *pad;
static void (*set_touch_dpad)(int);

JNIEXPORT void JNICALL Java_it_racnative_launcher_TouchPad_send(
        JNIEnv *env, jclass type, jint bits, jfloat lx, jfloat ly, jfloat rx, jfloat ry) {
    pthread_mutex_lock(&lock);
    // A quick tap can begin and end between two slow game frames.
    // Keep press edges for one SDL poll. A lifecycle reset discards them.
    if (bits < 0) {
        sample.pending = 0;
        bits = 0;
    }
    sample.pending |= bits & ~sample.buttons;
    sample.buttons = bits;
    sample.axis[0] = lx;
    sample.axis[1] = ly;
    sample.axis[2] = rx;
    sample.axis[3] = ry;
    pthread_mutex_unlock(&lock);
}

static void SDLCALL update_pad(void *unused) {
    // The overlay follows GLFW order. SDL uses south/east/west/north, then
    // back, guide, start, thumbs, shoulders and up/down/left/right.
    static const int bits[] = {0,1,2,3,6,8,7,9,10,4,5,11,13,14,12};
    if (!pad) return;
    pthread_mutex_lock(&lock);
    const int buttons = sample.buttons | sample.pending;
    sample.pending = 0;
    if (set_touch_dpad) set_touch_dpad(buttons & (15 << 11));
    for (int i=0; i<15; ++i) SDL_SetJoystickVirtualButton(pad, i, !!(buttons & (1 << bits[i])));
    for (int i=0; i<4; ++i) SDL_SetJoystickVirtualAxis(pad, i, (Sint16)(sample.axis[i]*32767));
    for (int i=0; i<2; ++i) SDL_SetJoystickVirtualAxis(pad, 4+i, (buttons & (1 << (15+i))) ? 32767 : -32768);
    pthread_mutex_unlock(&lock);
}

static bool attach_pad(void) {
    if (!SDL_InitSubSystem(SDL_INIT_GAMEPAD)) return false;
    SDL_VirtualJoystickDesc desc;
    SDL_INIT_INTERFACE(&desc);
    desc.type = SDL_JOYSTICK_TYPE_GAMEPAD;
    desc.name = "Touchscreen";
    desc.naxes = 6;
    desc.nbuttons = 15;
    desc.Update = update_pad;
    SDL_JoystickID id = SDL_AttachVirtualJoystick(&desc);
    pad = id ? SDL_OpenJoystick(id) : NULL;
    return pad && SDL_IsGamepad(id);
}

__attribute__((visibility("default"))) int SDL_main(int argc, char **argv) {
    const char *root = getenv("RAC_ANDROID_ROOT");
    char path[1024];
    if (!root || snprintf(path,sizeof(path),"%s/game.so",root) >= (int)sizeof(path) || chdir(root)) return 1;
    if (!freopen("game.log","w",stdout)) return 1;
    dup2(STDOUT_FILENO,STDERR_FILENO);
    setvbuf(stdout,NULL,_IOLBF,0);
    void *lib = dlopen(path, RTLD_NOW | RTLD_LOCAL);
    int (*start)(int,char**) = lib ? dlsym(lib,"SDL_main") : NULL;
    if (!start) {
        const char *why = dlerror();
        if (!why) why = "Missing SDL entry point";
        fprintf(stderr,"Cannot start SDL game: %s\n",why);
        FILE *log = fopen("boot.err","w");
        if (log) {
            fprintf(log,"%s\n",why);
            fclose(log);
        }
        return 1;
    }
    set_touch_dpad = dlsym(lib, "rac_android_set_touch_dpad");
    const char *touch = getenv("RAC_ANDROID_TOUCH");
    if (touch && *touch == '1' && !attach_pad()) fprintf(stderr,"Virtual gamepad: %s\n",SDL_GetError());
    return start(argc,argv);
}
