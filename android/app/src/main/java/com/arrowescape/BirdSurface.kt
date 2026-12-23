package com.arrowescape

import android.content.res.AssetManager
import android.graphics.SurfaceTexture
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.GLES20
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.util.Log
import android.view.TextureView
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import org.json.JSONObject
import java.nio.ByteBuffer
import java.nio.ByteOrder

class BirdSurfaceManager : SimpleViewManager<BirdSurface>() {
  override fun getName() = "BirdSurface"
  override fun createViewInstance(context: ThemedReactContext) = BirdSurface(context)

  @ReactProp(name = "scene")
  fun setScene(view: BirdSurface, data: String?) {
    if (!data.isNullOrBlank()) view.applyScene(JSONObject(data))
  }
}

private data class Pose(
  val home: Boolean = false, val active: Boolean = false, val motion: Boolean = false,
  val low: Boolean = false, val token: String = "", val action: Int = 0
)

/** Transparent layer restricted to the mascot's own bounds. Touch belongs to Pressable. */
class BirdSurface(private val react: ThemedReactContext) :
    TextureView(react), TextureView.SurfaceTextureListener {
  private var renderer: BirdRenderer? = null
  private var pose = Pose()

  init {
    isOpaque = false
    surfaceTextureListener = this
  }

  fun applyScene(data: JSONObject) {
    pose = Pose(data.getBoolean("home"), data.getBoolean("active"), data.getBoolean("motion"),
      data.getBoolean("low"), data.getString("token"), data.getInt("action"))
    refresh()
  }

  private fun refresh() {
    renderer?.update(if (windowVisibility == VISIBLE) pose else pose.copy(active = false))
  }

  override fun onWindowVisibilityChanged(visibility: Int) {
    super.onWindowVisibilityChanged(visibility)
    refresh()
  }

  override fun onSurfaceTextureAvailable(texture: SurfaceTexture, width: Int, height: Int) {
    renderer = BirdRenderer(context.assets, texture) {
      post {
        if (isAttachedToWindow && surfaceTexture === texture) {
          react.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("BirdSurfaceUnavailable", null)
        }
      }
    }.also { it.start(width, height) }
    refresh()
  }

  override fun onSurfaceTextureSizeChanged(texture: SurfaceTexture, width: Int, height: Int) {
    renderer?.resize(width, height)
  }

  override fun onSurfaceTextureUpdated(texture: SurfaceTexture) = Unit

  override fun onSurfaceTextureDestroyed(texture: SurfaceTexture): Boolean {
    val old = renderer ?: return true
    renderer = null
    old.release()
    return false // The worker owns the texture until its last swap finishes.
  }
}

/** All EGL calls, including teardown, run on the same worker. One indexed draw per frame. */
private class BirdRenderer(
  private val assets: AssetManager, private val texture: SurfaceTexture, private val fallback: () -> Unit
) : Runnable {
  private val thread = HandlerThread("ArrowBird").apply { start() }
  private val handler = Handler(thread.looper)
  private var display = EGL14.EGL_NO_DISPLAY
  private var context = EGL14.EGL_NO_CONTEXT
  private var surface = EGL14.EGL_NO_SURFACE
  private var pose = Pose()
  private var aspect = 1f
  private var count = 0
  private var clock = 0
  private var scene = 0
  private var failed = false
  private val origin = SystemClock.uptimeMillis()
  private var started = origin
  private val durations = intArrayOf(0, 820, 980, 1190, 540, 670, 1050, 1100, 980, 880)

  fun start(width: Int, height: Int) {
    handler.post {
      try {
        initGl()
        setSize(width, height)
      } catch (e: RuntimeException) {
        fail(e)
      } catch (e: java.io.IOException) {
        fail(e)
      }
    }
  }

  fun update(next: Pose) {
    handler.post {
      if (failed) return@post
      if (pose.token != next.token || pose.active != next.active) started = SystemClock.uptimeMillis()
      // Never replay the previous gesture on return from a pause or a settings panel.
      pose = if (!next.active || (!pose.active && next.token == pose.token)) next.copy(action = 0) else next
      handler.removeCallbacks(this)
      run()
    }
  }

  fun resize(width: Int, height: Int) {
    handler.post {
      if (failed) return@post
      setSize(width, height)
      handler.removeCallbacks(this)
      run()
    }
  }

  private fun setSize(width: Int, height: Int) {
    aspect = width.toFloat() / height.coerceAtLeast(1)
    GLES20.glViewport(0, 0, width, height)
  }

  override fun run() {
    val now = SystemClock.uptimeMillis()
    val elapsed = now - started
    val duration = durations.getOrNull(pose.action) ?: 0
    val reacting = elapsed < duration
    val progress = when {
      !reacting -> 1f
      !pose.motion -> .36f
      else -> elapsed.toFloat() / duration
    }
    val time = if (pose.motion) ((now - origin) % 256000) * .001f else 0f
    GLES20.glUniform4f(clock, time, progress, if (reacting) pose.action.toFloat() else 0f, flag(pose.motion))
    GLES20.glUniform4f(scene, aspect, flag(pose.home), flag(pose.low), elapsed * .001f)
    GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT or GLES20.GL_DEPTH_BUFFER_BIT)
    GLES20.glDrawElements(GLES20.GL_TRIANGLES, count, GLES20.GL_UNSIGNED_SHORT, 0)
    if (!EGL14.eglSwapBuffers(display, surface)) {
      fail(IllegalStateException("Swap failed: " + EGL14.eglGetError()))
      return
    }
    if (!pose.active) return
    val delay = when {
      !pose.motion && reacting -> duration - elapsed
      !pose.motion -> return
      reacting -> 32L
      pose.home -> 60L
      else -> 96L
    }
    // Leave room for puzzle drawing even when a software GPU misses its budget.
    val finished = SystemClock.uptimeMillis()
    val rest = if (reacting) 5L else minOf(delay, (finished - now) / 2 + 8L)
    handler.postAtTime(this, maxOf(now + delay, finished + rest))
  }

  private fun flag(value: Boolean) = if (value) 1f else 0f

  private fun config(samples: Int): EGLConfig? {
    val attributes = intArrayOf(EGL14.EGL_SURFACE_TYPE, EGL14.EGL_WINDOW_BIT,
      EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT, EGL14.EGL_RED_SIZE, 8,
      EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8,
      EGL14.EGL_DEPTH_SIZE, 16, EGL14.EGL_SAMPLES, samples, EGL14.EGL_NONE)
    val list = arrayOfNulls<EGLConfig>(1)
    val size = IntArray(1)
    return if (EGL14.eglChooseConfig(display, attributes, 0, list, 0, 1, size, 0) && size[0] > 0) list[0] else null
  }

  private fun initGl() {
    display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
    val version = IntArray(2)
    check(EGL14.eglInitialize(display, version, 0, version, 1))
    val cfg = config(4) ?: checkNotNull(config(0))
    context = EGL14.eglCreateContext(display, cfg, EGL14.EGL_NO_CONTEXT,
      intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE), 0)
    surface = EGL14.eglCreateWindowSurface(display, cfg, texture, intArrayOf(EGL14.EGL_NONE), 0)
    check(EGL14.eglMakeCurrent(display, surface, surface, context))
    val program = GLES20.glCreateProgram()
    for ((name, type) in listOf("bird.vert" to GLES20.GL_VERTEX_SHADER, "bird.frag" to GLES20.GL_FRAGMENT_SHADER)) {
      val shader = GLES20.glCreateShader(type)
      GLES20.glShaderSource(shader, assets.open(name).bufferedReader().use { it.readText() })
      GLES20.glCompileShader(shader)
      val status = IntArray(1)
      GLES20.glGetShaderiv(shader, GLES20.GL_COMPILE_STATUS, status, 0)
      check(status[0] != 0) { GLES20.glGetShaderInfoLog(shader) }
      GLES20.glAttachShader(program, shader)
      GLES20.glDeleteShader(shader)
    }
    GLES20.glLinkProgram(program)
    val status = IntArray(1)
    GLES20.glGetProgramiv(program, GLES20.GL_LINK_STATUS, status, 0)
    check(status[0] != 0) { GLES20.glGetProgramInfoLog(program) }
    GLES20.glUseProgram(program)
    clock = GLES20.glGetUniformLocation(program, "clock")
    scene = GLES20.glGetUniformLocation(program, "scene")
    val bytes = assets.open("bird.mesh").use { it.readBytes() }
    val mesh = ByteBuffer.allocateDirect(bytes.size).order(ByteOrder.LITTLE_ENDIAN)
    mesh.put(bytes)
    mesh.rewind()
    val vertexBytes = mesh.int * 56
    count = mesh.int
    check(8 + vertexBytes + count * 2 == bytes.size)
    val buffers = IntArray(2)
    GLES20.glGenBuffers(2, buffers, 0)
    GLES20.glBindBuffer(GLES20.GL_ARRAY_BUFFER, buffers[0])
    GLES20.glBufferData(GLES20.GL_ARRAY_BUFFER, vertexBytes, mesh, GLES20.GL_STATIC_DRAW)
    mesh.position(8 + vertexBytes)
    GLES20.glBindBuffer(GLES20.GL_ELEMENT_ARRAY_BUFFER, buffers[1])
    GLES20.glBufferData(GLES20.GL_ELEMENT_ARRAY_BUFFER, count * 2, mesh, GLES20.GL_STATIC_DRAW)
    var offset = 0
    for (name in listOf("pos", "normal", "tint", "joint", "local")) {
      val loc = GLES20.glGetAttribLocation(program, name)
      val size = if (name == "joint") 2 else 3
      GLES20.glEnableVertexAttribArray(loc)
      GLES20.glVertexAttribPointer(loc, size, GLES20.GL_FLOAT, false, 56, offset)
      offset += size * 4
    }
    GLES20.glEnable(GLES20.GL_DEPTH_TEST)
    GLES20.glClearColor(0f, 0f, 0f, 0f)
    check(GLES20.glGetError() == GLES20.GL_NO_ERROR)
    Log.i("ArrowBird", "3D mesh ready, triangles=" + count / 3)
  }

  private fun fail(e: Exception) {
    failed = true
    Log.w("ArrowBird", "Using illustrated companion", e)
    fallback()
  }

  fun release() {
    handler.removeCallbacksAndMessages(null)
    handler.post {
      if (display != EGL14.EGL_NO_DISPLAY) {
        EGL14.eglMakeCurrent(display, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT)
        if (surface != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(display, surface)
        if (context != EGL14.EGL_NO_CONTEXT) EGL14.eglDestroyContext(display, context)
        EGL14.eglReleaseThread()
        EGL14.eglTerminate(display)
      }
      handler.removeCallbacks(this)
      texture.release()
      thread.quitSafely()
    }
  }
}
