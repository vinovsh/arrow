package com.arrowescape

import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import kotlin.math.*

/** A bounded, reusable burst. Screen space keeps glints small even at 6x zoom. */
internal class BoardEffects(private val dp: Float, private val lite: Boolean) {
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
  private val palette = intArrayOf(0xffffb725.toInt(), 0xff2599ff.toInt(), 0xff1ccfb1.toInt(),
    0xffff8366.toInt(), 0xff9271ff.toInt())
  private val star = Path().apply {
    moveTo(0f, -1f)
    quadTo(.13f, -.13f, .85f, 0f)
    quadTo(.13f, .13f, 0f, 1f)
    quadTo(-.13f, .13f, -.85f, 0f)
    quadTo(-.13f, -.13f, 0f, -1f)
    close()
  }
  private var birth = 0L
  private var intensity = 0
  private var px = 0f
  private var py = 0f
  private var showing = false

  fun clear() { showing = false }
  fun burst(now: Long, x: Float, y: Float, power: Int) {
    birth = now
    px = x
    py = y
    intensity = power.coerceIn(1, 6)
    showing = true
  }

  fun draw(c: Canvas, now: Long, width: Int, height: Int): Boolean {
    if (!showing) return false
    val finale = intensity == 6
    val t = (now - birth) / (if (finale) 1070f else 410f + intensity * 64f)
    if (t >= 1f) { clear(); return false }
    val alpha = 1f - t * t
    if (finale) {
      val glow = sin(PI * min(t * 1.95, 1.0)).toFloat()
      c.drawColor((36 * glow).toInt().shl(24) or 0x39b8ff)
      paint.style = Paint.Style.STROKE
      paint.strokeWidth = dp * 3 * glow
      paint.color = 0x550da6ff
      paint.alpha = (126 * glow).toInt()
      c.drawCircle(px, py, min(width, height) * (.12f + t * .94f), paint)
    }
    val amount = if (lite) 3 + intensity else 3 + intensity * 3
    val u = if (finale) ((t - .09f) / .91f).coerceAtLeast(0f) else t
    if (u <= 0f) return true
    val progress = 1f - (1f-u).pow(3)
    paint.style = Paint.Style.FILL
    for (i in 0 until amount) {
      val a = i * 2.399963f + intensity * .5f
      val r = (.71f + .29f * (i % 3) / 2) * progress *
        (if (finale) min(width, height) * .52f else dp * (22 + intensity * 15))
      val x = px + cos(a) * r
      val y = py + sin(a) * r + dp * (21 * u * u - 19 * u)
      val size = dp * (if (finale) 8f else 2.9f + intensity * .52f) *
        min(1f, u * 8) * alpha * (1f + .24f * sin(i + u * 10))
      paint.color = palette[i % palette.size]
      paint.alpha = (alpha * 230).toInt()
      if (i % 3 == 1) {
        c.drawCircle(x, y, size * .55f, paint)
      } else {
        c.save()
        c.translate(x, y)
        c.rotate(u * 55 + 37 * i)
        c.scale(size, size)
        c.drawPath(star, paint)
        c.restore()
      }
    }
    return true
  }
}
