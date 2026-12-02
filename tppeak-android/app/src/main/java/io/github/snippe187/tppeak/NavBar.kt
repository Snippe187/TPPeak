package io.github.snippe187.tppeak

import android.animation.ArgbEvaluator
import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup
import android.view.animation.OvershootInterpolator
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.PopupWindow
import android.widget.ScrollView
import android.widget.TextView

/** Selbst gezeichnetes Linien-Symbol (24er Raster), Farbe und Größe lassen sich animieren. */
class IconView(context: Context, private val kind: String) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    var tint: Int = Ui.MUTED
        set(value) { field = value; invalidate() }

    override fun onDraw(canvas: Canvas) {
        val unit = minOf(width, height) / 24f
        canvas.save()
        canvas.translate((width - 24f * unit) / 2f, (height - 24f * unit) / 2f)
        canvas.scale(unit, unit)
        paint.color = tint
        paint.strokeWidth = 2f
        paint.style = Paint.Style.STROKE
        when (kind) {
            "home" -> {
                canvas.drawPath(Path().apply { moveTo(3f, 11f); lineTo(12f, 3f); lineTo(21f, 11f) }, paint)
                canvas.drawPath(Path().apply { moveTo(5.5f, 9.5f); lineTo(5.5f, 20f); lineTo(18.5f, 20f); lineTo(18.5f, 9.5f) }, paint)
                canvas.drawPath(Path().apply { moveTo(10f, 20f); lineTo(10f, 14f); lineTo(14f, 14f); lineTo(14f, 20f) }, paint)
            }
            "devices" -> {
                canvas.drawRoundRect(RectF(3f, 4f, 21f, 15.5f), 2.5f, 2.5f, paint)
                canvas.drawLine(8f, 20f, 16f, 20f, paint)
                canvas.drawLine(12f, 15.5f, 12f, 20f, paint)
            }
            "radios" -> {
                for (radius in listOf(5f, 9f, 13f)) canvas.drawArc(RectF(12f - radius, 19f - radius, 12f + radius, 19f + radius), 225f, 90f, false, paint)
                paint.style = Paint.Style.FILL
                canvas.drawCircle(12f, 19f, 1.7f, paint)
            }
            "speedtest" -> {
                canvas.drawArc(RectF(3f, 4f, 21f, 22f), 150f, 240f, false, paint)
                canvas.drawLine(12f, 13f, 16.5f, 8f, paint)
                paint.style = Paint.Style.FILL
                canvas.drawCircle(12f, 13f, 1.8f, paint)
            }
            else -> { // "more": drei Punkte
                paint.style = Paint.Style.FILL
                for (x in listOf(5.5f, 12f, 18.5f)) canvas.drawCircle(x, 12f, 2f, paint)
            }
        }
        canvas.restore()
    }
}

/**
 * Untere Navigationsleiste mit vier Hauptbereichen und „Mehr“ (Aufklappmenü mit den übrigen Bereichen).
 * Der gewählte Eintrag bekommt eine Kapsel hinter dem Symbol, das Symbol färbt sich gelb und federt.
 */
class NavBar(
    private val context: Context,
    private val onSelect: (String) -> Unit,
) : FrameLayout(context) {
    private class Item(val root: LinearLayout, val pill: View, val icon: IconView, val label: TextView)

    private val items = ArrayList<Item>()
    private var selected = -1
    private var currentRoute: String? = null
    private var popup: PopupWindow? = null

    init {
        background = Ui.rounded(context, Ui.BG2, 0)
        elevation = Ui.dp(context, 8).toFloat()
        val row = LinearLayout(context).apply { gravity = Gravity.CENTER }
        val kinds = Nav.main + "more"
        kinds.forEachIndexed { index, kind ->
            val item = buildItem(kind, index)
            items.add(item)
            row.addView(item.root, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f))
        }
        addView(row, LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(context, 64)))
        select(null)
    }

    private fun buildItem(kind: String, index: Int): Item {
        val root = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            isClickable = true
            background = Ui.ripple(ColorDrawable(Color.TRANSPARENT), 0x22FFFFFF)
        }
        val iconBox = FrameLayout(context)
        val pill = View(context).apply {
            background = Ui.rounded(context, 0x2BFF8A5C, 16)
            alpha = 0f
        }
        iconBox.addView(pill, FrameLayout.LayoutParams(Ui.dp(context, 56), Ui.dp(context, 30), Gravity.CENTER))
        val icon = IconView(context, kind)
        iconBox.addView(icon, FrameLayout.LayoutParams(Ui.dp(context, 24), Ui.dp(context, 24), Gravity.CENTER))
        root.addView(iconBox, LinearLayout.LayoutParams(Ui.dp(context, 56), Ui.dp(context, 30)))
        val label = TextView(context).apply {
            text = labelOf(if (kind == "more") "more" else kind)
            textSize = 11f
            setTextColor(Ui.MUTED)
            typeface = Typeface.DEFAULT_BOLD
            setPadding(0, Ui.dp(context, 3), 0, 0)
            maxLines = 1
        }
        root.addView(label)
        root.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
            if (kind == "more") showMore() else onSelect(kind)
        }
        Ui.pressable(root)
        return Item(root, pill, icon, label)
    }

    private fun labelOf(id: String): String {
        val resource = context.resources.getIdentifier("nav_$id", "string", context.packageName)
        return if (resource != 0) context.getString(resource) else id
    }

    private fun groupLabel(group: String): String {
        val resource = context.resources.getIdentifier("group_$group", "string", context.packageName)
        return if (resource != 0) context.getString(resource) else group
    }

    /** Aktuellen Bereich anzeigen (aus der Adresse der Weboberfläche). */
    fun select(route: String?) {
        currentRoute = route
        val tab = Nav.tabOf(route)
        if (tab == selected) return
        selected = tab
        items.forEachIndexed { index, item -> style(item, index == tab) }
    }

    private fun style(item: Item, on: Boolean) {
        item.pill.animate().alpha(if (on) 1f else 0f).scaleX(if (on) 1f else 0.5f).setDuration(220).start()
        ValueAnimator.ofObject(ArgbEvaluator(), item.icon.tint, if (on) Ui.YELLOW else Ui.MUTED).apply {
            duration = 220
            addUpdateListener { item.icon.tint = it.animatedValue as Int }
            start()
        }
        item.label.setTextColor(if (on) Ui.YELLOW else Ui.MUTED)
        if (on) item.icon.animate().scaleX(1.18f).scaleY(1.18f).setDuration(120).withEndAction {
            item.icon.animate().scaleX(1f).scaleY(1f).setDuration(260).setInterpolator(OvershootInterpolator(3f)).start()
        }.start()
    }

    /** Aufklappmenü mit allen übrigen Bereichen, gruppiert; wächst aus der unteren rechten Ecke. */
    private fun showMore() {
        popup?.dismiss()
        val list = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(Ui.dp(context, 6), Ui.dp(context, 8), Ui.dp(context, 6), Ui.dp(context, 8))
        }
        for ((group, ids) in Nav.more) {
            list.addView(TextView(context).apply {
                text = groupLabel(group).uppercase()
                setTextColor(Ui.SAND)
                textSize = 11f
                letterSpacing = 0.12f
                typeface = Typeface.DEFAULT_BOLD
                setPadding(Ui.dp(context, 12), Ui.dp(context, 10), Ui.dp(context, 12), Ui.dp(context, 4))
            })
            for (id in ids) {
                list.addView(TextView(context).apply {
                    text = labelOf(id)
                    textSize = 16f
                    setTextColor(if (id == currentRoute) Ui.YELLOW else Color.WHITE)
                    setPadding(Ui.dp(context, 12), Ui.dp(context, 11), Ui.dp(context, 12), Ui.dp(context, 11))
                    background = Ui.ripple(ColorDrawable(Color.TRANSPARENT), 0x22FFFFFF)
                    isClickable = true
                    setOnClickListener {
                        it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                        popup?.dismiss()
                        onSelect(id)
                    }
                })
            }
        }
        val scroll = ScrollView(context).apply {
            addView(list)
            background = Ui.rounded(context, Ui.TILE, 18, Ui.EDGE, 1)
            elevation = Ui.dp(context, 12).toFloat()
            overScrollMode = View.OVER_SCROLL_NEVER
        }
        val width = Ui.dp(context, 250)
        scroll.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY), View.MeasureSpec.UNSPECIFIED)
        val limit = (context.resources.displayMetrics.heightPixels * 0.62f).toInt()
        val height = minOf(scroll.measuredHeight, limit)
        val window = PopupWindow(scroll, width, height, true).apply {
            setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
            isOutsideTouchable = true
        }
        popup = window
        window.showAtLocation(this, Gravity.BOTTOM or Gravity.END, Ui.dp(context, 10), this.height + Ui.dp(context, 8))
        scroll.pivotX = width.toFloat()
        scroll.pivotY = height.toFloat()
        scroll.alpha = 0f
        scroll.scaleX = 0.85f
        scroll.scaleY = 0.8f
        scroll.animate().alpha(1f).scaleX(1f).scaleY(1f).setDuration(220).setInterpolator(OvershootInterpolator(1.2f)).start()
    }
}
