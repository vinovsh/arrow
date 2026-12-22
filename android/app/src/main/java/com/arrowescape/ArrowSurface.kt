package com.arrowescape

import android.app.ActivityManager
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.os.Build
import android.os.SystemClock
import android.view.MotionEvent
import android.view.View
import com.facebook.react.bridge.Arguments
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp
import org.json.JSONObject
import kotlin.math.*

/** One atomic scene update per game action. No bridge calls per animation frame. */
class ArrowSurfaceManager : SimpleViewManager<ArrowSurface>() {
  override fun getName() = "ArrowSurface"
  override fun createViewInstance(context: ThemedReactContext) = ArrowSurface(context)

  @ReactProp(name = "scene")
  fun setScene(view: ArrowSurface, data: String?) {
    if (!data.isNullOrEmpty()) view.applyScene(JSONObject(data))
  }
}

private const val BLUE = 0xff1987fc.toInt()
private const val RED = 0xffff3d35.toInt()

/** Paths use tail-first unit coordinates. Static and moving ink share this geometry. */
private class Rope(token: String) {
  val length = token.length - 2
  val xs = FloatArray(length + 1)
  val ys = FloatArray(length + 1)
  val dx: Float
  val dy: Float
  val x: Float
  val y: Float
  val turns: IntArray

  init {
    xs[0] = (token[0] - 'A').toFloat()
    ys[0] = (token[1] - 'A').toFloat()
    val corners = mutableListOf<Int>()
    for (i in 1..length) {
      val d = token[i + 1]
      xs[i] = xs[i - 1] + when (d) { 'R' -> 1f; 'L' -> -1f; else -> 0f }
      ys[i] = ys[i - 1] + when (d) { 'D' -> 1f; 'U' -> -1f; else -> 0f }
      if (i > 1 && token[i] != d) corners.add(i - 1)
    }
    turns = corners.toIntArray()
    x = xs[length]
    y = ys[length]
    dx = x - xs[length - 1]
    dy = y - ys[length - 1]
  }

  // Follow only the visible prefix. Emit the tip once the line reaches its head.
  fun reveal(body: Path, tip: Path, amount: Float) {
    if (amount <= 0f) return
    if (amount >= 1f) { trace(body, tip, 0f, false); return }
    val end = min(amount * length, length - .0001f)
    body.moveTo(xs[0], ys[0])
    for (i in turns) {
      if (i >= end) break
      val r = min(.11f, (end - i) * .5f)
      body.lineTo(xs[i] + (xs[i-1]-xs[i]) * r, ys[i] + (ys[i-1]-ys[i]) * r)
      body.quadTo(xs[i], ys[i], xs[i] + (xs[i+1]-xs[i]) * r, ys[i] + (ys[i+1]-ys[i]) * r)
    }
    val n = min(length - 1, end.toInt())
    body.lineTo(xs[n] + (xs[n+1]-xs[n]) * (end-n), ys[n] + (ys[n+1]-ys[n]) * (end-n))
  }

  fun trace(body: Path, tip: Path, slide: Float, mini: Boolean) {
    val hx = x + dx * slide
    val hy = y + dy * slide
    if (slide >= length) {
      body.moveTo(hx - dx * length, hy - dy * length)
    } else {
      val n = slide.toInt()
      val f = slide - n
      body.moveTo(xs[n] + (xs[n + 1] - xs[n]) * f, ys[n] + (ys[n + 1] - ys[n]) * f)
      for (i in turns) {
        if (i <= slide + .001f) continue
        val r = min(.11f, (i - slide) * .49f)
        body.lineTo(xs[i] + (xs[i - 1] - xs[i]) * r, ys[i] + (ys[i - 1] - ys[i]) * r)
        body.quadTo(xs[i], ys[i], xs[i] + (xs[i + 1] - xs[i]) * .11f, ys[i] + (ys[i + 1] - ys[i]) * .11f)
      }
    }
    body.lineTo(hx - .025f * dx, hy - .025f * dy)
    val w = if (mini) .30f else .25f
    val l = if (mini) .292f else .253f
    tip.moveTo(hx + dx * (l + .013f), hy + dy * (l + .013f))
    tip.lineTo(hx - dx * l - dy * w, hy - dy * l + dx * w)
    tip.lineTo(hx - dx * l + dy * w, hy - dy * l - dx * w)
    tip.close()
  }
}

private data class Flight(val rope: Rope, val start: Long, val travel: Float, val duration: Float)

class ArrowSurface(private val react: ThemedReactContext) : View(react) {
  private val density = resources.displayMetrics.density
  private val brush = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    strokeCap = Paint.Cap.ROUND
    strokeJoin = Paint.Join.ROUND
  }
  private val bodies = Path()
  private val heads = Path()
  private val movingBody = Path()
  private val movingTip = Path()
  private var dots = FloatArray(0)
  private var dotCount = 0
  private var session = -1
  private var columns = 0
  private var rows = 0
  private var small = false
  private var night = false
  private var pieces = emptyList<Rope>()
  private var removed = BooleanArray(0)
  private var blocked = -1
  private var selected = -1
  private var distance = 0
  private var bump = 0
  private var lastViewport = 0
  private var bounce: Flight? = null
  private val flights = mutableListOf<Flight>()
  private var scale = 1f
  private var zoom = 1f
  private var offsetX = 0f
  private var offsetY = 0f
  private var leftEdge = 0f
  private var topEdge = 0f
  private var intro = -1L
  private var framing = 1f
  private var spark = 0
  private var celebrating = false
  private var finishing = false
  private var effects: BoardEffects? = null
  private var layer: StationaryLayer? = null
  private var stationaryDirty = true
  private var canCache = false
  private val lowRam by lazy(LazyThreadSafetyMode.NONE) {
    react.getSystemService(ActivityManager::class.java)?.isLowRamDevice == true
  }

  private fun burst(now: Long, x: Float, y: Float, power: Int) {
    if (effects == null) {
      effects = BoardEffects(density, lowRam)
    }
    effects?.burst(now, x, y, power)
  }

  private fun endIntro() {
    intro = -1L
    framing = 1f
  }

  fun applyScene(data: JSONObject) {
    val next = data.getInt("session")
    val changed = next != session
    val viewport = data.optInt("viewport")
    val serial = data.optInt("bump")
    val motion = data.optBoolean("motion")
    val now = SystemClock.uptimeMillis()
    if (changed) {
      cancelTouch()
      session = next
      small = data.optBoolean("mini")
      endIntro()
      if (!small && motion && data.optBoolean("intro")) intro = 0L
      finishing = false
      celebrating = false
      effects?.clear()
      columns = data.getInt("w")
      rows = data.getInt("h")
      pieces = data.getString("code").split('.').map { Rope(it) }
      removed = BooleanArray(pieces.size)
      dots = FloatArray(columns * rows * 2)
      flights.clear()
      bounce = null
    }
    if (changed || viewport != lastViewport) {
      val magnify = !changed && data.optBoolean("zoomed")
      val unit = scale / zoom
      zoom = when {
        !magnify -> 1f
        zoom > 1.001f -> zoom
        else -> (25f * density / unit).coerceIn(1.65f, 6f)
      }
      offsetX = 0f
      offsetY = 0f
      if (magnify) {
        pieces.getOrNull(data.optInt("focus", -1))?.let { p ->
          offsetX = ((columns - 1) / 2f - p.x) * unit * zoom
          offsetY = ((rows - 1) / 2f - p.y) * unit * zoom
        }
      }
      updateTransform()
    }
    lastViewport = viewport
    if (!data.optBoolean("intro") || !motion) endIntro()
    if (!motion) {
      effects?.clear()
      flights.clear()
      bounce = null
    }
    val dark = data.optBoolean("night")
    if (night != dark) stationaryDirty = true
    night = dark
    canCache = !small && motion && Build.VERSION.SDK_INT >= 29 && !lowRam
    if (!canCache) layer = null
    val cue = data.optInt("spark")
    val power = data.optInt("power")
    if (motion && !changed && cue != spark && power in 1..5) {
      pieces.getOrNull(data.optInt("arrow", -1))?.let { p ->
        burst(now, (leftEdge + scale * p.x).coerceIn(0f, width.toFloat()),
          (topEdge + scale * p.y).coerceIn(0f, height.toFloat()), power)
      }
    }
    spark = cue
    val win = data.optBoolean("celebrating")
    if (motion && win && !celebrating) burst(now, width / 2f, height / 2f, 6)
    celebrating = win
    var redrawPaths = changed
    val gone = data.optJSONArray("gone")
    if (gone != null) {
      for (i in 0 until gone.length()) {
        val index = gone.getInt(i)
        if (removed[index]) continue
        redrawPaths = true
        if (!changed && motion) {
          val p = pieces[index]
          val edge = when {
            p.dx > 0 -> (width - leftEdge) / scale - p.x
            p.dx < 0 -> leftEdge / scale + p.x
            p.dy > 0 -> (height - topEdge) / scale - p.y
            else -> topEdge / scale + p.y
          }
          val travel = p.length + max(edge + 1f, 1f)
          flights.add(Flight(p, now, travel, (224f + travel * 7.25f).coerceIn(335f, 650f)))
        }
        removed[index] = true
      }
    }
    if (!changed && redrawPaths && gone?.length() == pieces.size) {
      effects?.clear()
      finishing = true
    }
    val previous = blocked
    val previousFocus = selected
    blocked = data.optInt("bad", -1)
    selected = data.optInt("focus", -1)
    distance = data.optInt("distance")
    if (previous != blocked) bounce = null
    if (blocked >= 0 && bump != serial && !changed && motion) {
      val k = data.optInt("stop", 1)
      bounce = Flight(pieces[blocked], now, max(.25f, k - .54f), (250f + k * 13f).coerceIn(270f, 435f))
    }
    bump = serial
    // Zoom and preference changes reuse the existing stationary paths.
    if (redrawPaths || previous != blocked || previousFocus != selected) rebuildPaths()
    invalidate()
  }

  private fun rebuildPaths() {
    stationaryDirty = true
    bodies.rewind()
    heads.rewind()
    dotCount = 0
    for (i in pieces.indices) {
      val p = pieces[i]
      if (removed[i]) {
        for (j in p.xs.indices) {
          dots[dotCount++] = p.xs[j]
          dots[dotCount++] = p.ys[j]
        }
      } else if (i != blocked && i != selected) {
        p.trace(bodies, heads, 0f, small)
      }
    }
  }

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    stationaryDirty = true
    updateTransform()
  }

  private fun updateTransform() {
    if (columns <= 0 || width <= 0 || height <= 0) return
    val fraction = when { columns >= 21 -> .952f; columns >= 14 -> .912f; else -> .8f }
    val unit = if (small) min(width / (columns + .6f), height / (rows + .6f))
      else minOf(width * fraction / columns, height * .945f / rows, 35f * density)
    scale = unit * zoom
    // Let the outermost heads move far enough inside the screen for touch.
    val margin = if (zoom > 1.001f) density else 0f
    val mx = max(0f, (columns * scale - width) / 2 + 17f * margin)
    val my = max(0f, (rows * scale - height) / 2 + 18f * margin)
    offsetX = offsetX.coerceIn(-mx, mx)
    offsetY = offsetY.coerceIn(-my, my)
    leftEdge = (width - scale * (columns - 1)) / 2 + offsetX
    topEdge = (height - scale * (rows - 1)) / 2 + offsetY
  }

  private fun paintPair(canvas: Canvas, body: Path, tip: Path, color: Int, weight: Float) {
    brush.color = color
    brush.style = Paint.Style.STROKE
    brush.strokeWidth = weight
    canvas.drawPath(body, brush)
    brush.style = Paint.Style.FILL_AND_STROKE
    brush.strokeWidth = if (small) .12f else .085f
    canvas.drawPath(tip, brush)
  }

  private fun paintOne(c: Canvas, p: Rope, ink: Int, weight: Float, slide: Float) {
    movingBody.rewind()
    movingTip.rewind()
    p.trace(movingBody, movingTip, slide, small)
    paintPair(c, movingBody, movingTip, ink, weight)
  }

  private fun drawIntro(c: Canvas, now: Long, ink: Int, weight: Float): Boolean {
    if (intro < 0L) return false
    if (intro == 0L) intro = now
    val ms = (now - intro).toFloat()
    if (ms >= 1020f) { endIntro(); return false }
    val frame = (ms / 1020f).coerceIn(0f, 1f)
    framing = 1f + .061f * cos(frame * 5.25f) * (1f - frame)
    c.save()
    c.scale(framing, framing, width / 2f, height / 2f)
    c.translate(leftEdge, topEdge)
    c.scale(scale, scale)
    if (ms < 535f) {
      movingBody.rewind()
      movingTip.rewind()
      for (i in pieces.indices) {
        val p = pieces[i]
        val delay = (i * 23 % 85)
        val t = ((ms - delay) / min(450f, 190f + p.length * 17f)).coerceIn(0f, 1f)
        p.reveal(movingBody, movingTip, t * (1.55f - .55f * t))
      }
      paintPair(c, movingBody, movingTip, ink, weight)
    } else {
      paintPair(c, bodies, heads, ink, weight)
    }
    c.restore()
    postInvalidateOnAnimation()
    return true
  }

  private fun paintStationary(canvas: Canvas, ink: Int, weight: Float) {
    if (dotCount > 0) {
      brush.color = if (night) 0xff475b79.toInt() else 0xffc1cfe4.toInt()
      brush.style = Paint.Style.STROKE
      brush.strokeWidth = 2 * (1.45f * density / scale).coerceIn(.063f, .092f)
      canvas.drawPoints(dots, 0, dotCount, brush)
    }
    paintPair(canvas, bodies, heads, ink, weight)
  }

  // The one fitted play surface can reuse its composited background between taps.
  // Never allocate layers for the 25 thumbnails, zoom gestures or low-memory devices.
  @android.annotation.TargetApi(29)
  private inner class StationaryLayer {
    private val node = android.graphics.RenderNode("Arrow board").apply {
      setUseCompositingLayer(true, null)
    }

    fun draw(target: Canvas, ink: Int, weight: Float) {
      if (stationaryDirty || !node.hasDisplayList()) {
        node.setPosition(0, 0, width, height)
        val c = node.beginRecording(width, height)
        try {
          c.translate(leftEdge, topEdge)
          c.scale(scale, scale)
          paintStationary(c, ink, weight)
        } finally {
          node.endRecording()
        }
        stationaryDirty = false
      }
      target.drawRenderNode(node)
    }
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    if (pieces.isEmpty()) return
    val now = SystemClock.uptimeMillis()
    val weight = if (small) .227f else (1.69f * density / scale).coerceIn(.187f, .207f)
    val ink = if (night) 0xffe7efff.toInt() else 0xff031339.toInt()
    val blue = if (night) 0xff60caff.toInt() else BLUE
    if (drawIntro(canvas, now, ink, weight)) return
    canvas.save()
    // Keep guides and exiting tails inside the play area even if the parent opts out of clipping.
    canvas.clipRect(0, 0, width, height)
    val cached = canCache && canvas.isHardwareAccelerated && zoom == 1f &&
      width > 0 && height > 0 && width.toLong() * height <= 2800000L
    if (cached && Build.VERSION.SDK_INT >= 29) {
      if (layer == null) layer = StationaryLayer()
      layer?.draw(canvas, ink, weight)
    }
    canvas.translate(leftEdge, topEdge)
    canvas.scale(scale, scale)
    if (!cached) paintStationary(canvas, ink, weight)
    if (blocked >= 0 && blocked != selected && !removed[blocked]) {
      var slide = 0f
      canvas.save()
      bounce?.let {
        val t = (now - it.start) / it.duration
        if (t >= 1) bounce = null
        else {
          slide = it.travel * if (t < .42f) sin(1.570796f * t / .42f) else ((1 - t) / .58f).pow(2)
          val p = pieces[blocked]
          val shake = .115f * sin(t * 23f) * (1 - t)
          canvas.translate(p.dy * shake, -p.dx * shake)
          paintOne(canvas, p, 0x3dff753d, weight + .39f, slide)
        }
      }
      paintOne(canvas, pieces[blocked], RED, weight, slide)
      canvas.restore()
    } else {
      bounce = null
    }
    if (selected >= 0 && !removed[selected]) {
      val p = pieces[selected]
      val guide = if (distance == 0) blue else RED
      brush.color = guide
      brush.style = Paint.Style.STROKE
      brush.strokeWidth = .10f
      val reach = if (distance > 0) distance - .18f else max(columns, rows) + 2f
      var k = .5f
      while (k < reach) {
        val e = min(k + .19f, reach)
        canvas.drawLine(p.x + p.dx * k, p.y + p.dy * k, p.x + p.dx * e, p.y + p.dy * e, brush)
        k += .41f
      }
      if (distance > 0) canvas.drawCircle(p.x + p.dx * distance, p.y + p.dy * distance, .42f, brush)
      paintOne(canvas, p, (guide and 0xffffff) or 0x24000000, weight + .36f, 0f)
      paintOne(canvas, p, guide, weight, 0f)
    }
    for (i in flights.lastIndex downTo 0) {
      val a = flights[i]
      val t = (now - a.start) / a.duration
      if (t >= 1f) flights.removeAt(i)
      else {
        val slide = a.travel * (.81f * t + .19f * t * t)
        if (t < .48f) paintOne(canvas, a.rope, 0x30198aff, weight + .28f * (1 - t / .48f), slide)
        paintOne(canvas, a.rope, blue, weight, slide)
      }
    }
    canvas.restore()
    if (finishing && flights.isEmpty()) {
      finishing = false
      emit("settled")
    }
    val burstActive = effects?.draw(canvas, now, width, height) == true
    if (flights.isNotEmpty() || bounce != null || burstActive) postInvalidateOnAnimation()
  }

  private var pressed = false
  private var multiple = false
  private var downX = 0f
  private var downY = 0f
  private var rawX = 0f
  private var rawY = 0f
  private var startX = 0f
  private var startY = 0f
  private var startZoom = 1f
  private var span = 1f
  private val held = Runnable {
    if (pressed && !multiple) {
      pressed = false
      emit("hold")
    }
  }

  private fun emit(action: String) {
    val event = Arguments.createMap().apply {
      putString("action", action)
      putInt("session", session)
      putDouble("x", ((downX - leftEdge) / scale).toDouble())
      putDouble("y", ((downY - topEdge) / scale).toDouble())
      putDouble("radius", (16f * density / scale).coerceIn(.46f, .73f).toDouble())
      putBoolean("zoomed", zoom > 1.001f)
    }
    react.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit("ArrowSurfaceInput", event)
  }

  private fun cancelTouch() {
    removeCallbacks(held)
    pressed = false
    multiple = false
  }

  override fun onDetachedFromWindow() {
    cancelTouch()
    effects?.clear()
    layer = null
    stationaryDirty = true
    flights.clear()
    bounce = null
    endIntro()
    super.onDetachedFromWindow()
  }

  override fun onTouchEvent(e: MotionEvent): Boolean {
    if (small || pieces.isEmpty()) return false
    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        cancelTouch()
        parent?.requestDisallowInterceptTouchEvent(true)
        // A tap during the entrance immediately plays in the visible coordinate system.
        downX = width / 2f + (e.x - width / 2f) / framing
        downY = height / 2f + (e.y - height / 2f) / framing
        if (intro >= 0L) { endIntro(); invalidate() }
        rawX = e.x
        rawY = e.y
        startX = offsetX
        startY = offsetY
        pressed = true
        postDelayed(held, 420)
      }
      MotionEvent.ACTION_POINTER_DOWN -> {
        removeCallbacks(held)
        pressed = false
        multiple = true
        startX = offsetX
        startY = offsetY
        startZoom = zoom
        downX = (e.x + e.getX(1)) / 2
        downY = (e.y + e.getY(1)) / 2
        span = max(1f, hypot(e.x - e.getX(1), e.y - e.getY(1)))
      }
      MotionEvent.ACTION_MOVE -> {
        if (multiple && e.pointerCount == 2) {
          val d = hypot(e.x - e.getX(1), e.y - e.getY(1))
          val wasZoomed = zoom > 1.001f
          zoom = (startZoom * d / span).coerceIn(1f, 6f)
          offsetX = (e.x + e.getX(1) - width) / 2 - (downX - width / 2f - startX) * zoom / startZoom
          offsetY = (e.y + e.getY(1) - height) / 2 - (downY - height / 2f - startY) * zoom / startZoom
          updateTransform()
          if (wasZoomed != (zoom > 1.001f)) emit("zoom")
          invalidate()
        } else if (!multiple && hypot(e.x - rawX, e.y - rawY) > 7f * density) {
          removeCallbacks(held)
          pressed = false
          offsetX = startX + e.x - rawX
          offsetY = startY + e.y - rawY
          updateTransform()
          invalidate()
        }
      }
      MotionEvent.ACTION_UP -> {
        if (pressed && !multiple && hypot(e.x - rawX, e.y - rawY) < 9f * density) emit("tap")
        cancelTouch()
      }
      MotionEvent.ACTION_CANCEL -> cancelTouch()
    }
    return true
  }
}
