package io.github.snippe187.tppeak

import android.annotation.SuppressLint
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.view.MotionEvent
import android.view.View
import android.view.animation.DecelerateInterpolator
import android.view.animation.OvershootInterpolator

/** Farben und kleine Bausteine im Stil der Weboberfläche (dunkel, Retro-Sonne). Alles ohne Fremdbibliotheken. */
object Ui {
    const val BG = 0xFF000000.toInt()
    const val BG2 = 0xFF0C101C.toInt()
    const val TILE = 0xFF121829.toInt()
    const val EDGE = 0x50FF8A5C
    const val SAND = 0xFFFFC38A.toInt()
    const val MUTED = 0xFFC7CEDF.toInt()
    const val YELLOW = 0xFFFFD35C.toInt()
    const val ORANGE = 0xFFFF8A5C.toInt()
    const val RED = 0xFFFF5E62.toInt()
    const val GREEN = 0xFF7BD88F.toInt()

    fun dp(context: Context, value: Int): Int = (value * context.resources.displayMetrics.density + 0.5f).toInt()

    fun rounded(context: Context, color: Int, radiusDp: Int, strokeColor: Int = 0, strokeDp: Int = 0): GradientDrawable =
        GradientDrawable().apply {
            setColor(color)
            cornerRadius = dp(context, radiusDp).toFloat()
            if (strokeDp > 0) setStroke(dp(context, strokeDp), strokeColor)
        }

    fun sun(context: Context, radiusDp: Int): GradientDrawable =
        GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(YELLOW, RED)).apply {
            cornerRadius = dp(context, radiusDp).toFloat()
        }

    fun page(): GradientDrawable = GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(BG, BG2))

    fun ripple(content: Drawable, color: Int = 0x33FFFFFF): RippleDrawable = RippleDrawable(ColorStateList.valueOf(color), content, null)

    fun dot(context: Context, color: Int, sizeDp: Int = 12): View = View(context).apply {
        background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(color) }
        layoutParams = android.widget.LinearLayout.LayoutParams(dp(context, sizeDp), dp(context, sizeDp))
    }

    /** Beim Drücken leicht schrumpfen und beim Loslassen zurückfedern; der Klick bleibt unberührt. */
    @SuppressLint("ClickableViewAccessibility")
    fun pressable(view: View) {
        view.setOnTouchListener { v, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> v.animate().scaleX(0.97f).scaleY(0.97f).setDuration(90).start()
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL ->
                    v.animate().scaleX(1f).scaleY(1f).setDuration(220).setInterpolator(OvershootInterpolator(2.2f)).start()
            }
            false
        }
    }

    /** Erscheint von unten ein, eingeblendet und leicht gewachsen; mit Verzögerung für gestaffelte Listen. */
    fun appear(view: View, delayMs: Long = 0, distanceDp: Int = 24) {
        view.alpha = 0f
        view.translationY = dp(view.context, distanceDp).toFloat()
        view.scaleX = 0.97f
        view.scaleY = 0.97f
        view.animate().alpha(1f).translationY(0f).scaleX(1f).scaleY(1f)
            .setStartDelay(delayMs).setDuration(380).setInterpolator(DecelerateInterpolator(1.8f)).start()
    }

    fun chip(context: Context, text: String): android.widget.TextView = android.widget.TextView(context).apply {
        this.text = text
        setTextColor(SAND)
        textSize = 12f
        setPadding(dp(context, 10), dp(context, 3), dp(context, 10), dp(context, 3))
        background = rounded(context, Color.TRANSPARENT, 12, EDGE, 1)
    }
}
