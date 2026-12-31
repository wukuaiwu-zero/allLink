package com.alllink.home

import android.app.Activity
import android.content.Intent
import android.graphics.BitmapFactory
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.graphics.PathParser
import androidx.core.view.WindowCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.alllink.home.scan.ScanLibraryActivity
import dev.liquidglass.components.*
import dev.liquidglass.core.*
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*
import org.json.JSONObject

internal val paper
    get() = Color(0xfff6f5f1)
internal val accent
    @Composable get() = MaterialTheme.colorScheme.primary
internal val panel
    @Composable get() = MaterialTheme.colorScheme.surface
internal val muted
    @Composable get() = MaterialTheme.colorScheme.onSurfaceVariant
internal val ink
    @Composable get() = MaterialTheme.colorScheme.onSurface
internal val soft
    @Composable get() = MaterialTheme.colorScheme.surfaceVariant
internal val LocalScan = staticCompositionLocalOf<() -> Unit> { {} }
internal val LocalPhoto = staticCompositionLocalOf<ImageBitmap> { error("Missing photo") }
private val vectors = staticCompositionLocalOf<JSONObject> { JSONObject() }
internal val pages = listOf("我的家", "场景", "管家", "动态", "设置")
private val pageIcons = listOf("house", "layers-3", "sparkles", "bell", "sliders-horizontal")

class MainActivity : ComponentActivity() {
    private val state by viewModels<HomeState>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val background = GlassBackdropLayout(this).apply { captureScale = .24f }
        val paths = assets.open("icons.json").bufferedReader().use { JSONObject(it.readText()) }
        val photo = assets.open("home.webp").use { BitmapFactory.decodeStream(it).asImageBitmap() }
        background.addView(
            ComposeView(this).apply {
                setContent {
                    val launcher =
                        rememberLauncherForActivityResult(
                            ActivityResultContracts.StartActivityForResult()
                        ) {
                            state.readPlan(it.resultCode == Activity.RESULT_OK)
                        }
                    CompositionLocalProvider(
                        vectors provides paths,
                        LocalPhoto provides photo,
                        LocalScan provides
                            {
                                launcher.launch(
                                    Intent(this@MainActivity, ScanLibraryActivity::class.java)
                                )
                            },
                    ) {
                        App(state)
                    }
                }
            }
        )
        setContentView(background)
        state.readPlan()
        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.RESUMED) {
                launch {
                    snapshotFlow { state.hub }.collectLatest { link ->
                        if (link == null) return@collectLatest
                        var backoff = 1000L
                        while (isActive) {
                            link.changes().collect {
                                backoff = 1000L
                                state.refresh(true)
                            }
                            if (state.hub === link) state.refresh(true)
                            delay(backoff)
                            backoff = (backoff * 2).coerceAtMost(30000L)
                        }
                    }
                }
                while (isActive) {
                    state.refresh(true)
                    delay(20000)
                }
            }
        }
    }

    @Composable
    private fun App(s: HomeState) {
        val dark =
            when (s.theme) {
                "深色" -> true
                "浅色" -> false
                else -> isSystemInDarkTheme()
            }
        val colors =
            if (dark)
                darkColorScheme(
                    primary = Color(0xffffc987),
                    onPrimary = Color(0xff432608),
                    secondaryContainer = Color(0xff493624),
                    onSecondaryContainer = Color(0xfff8ddc1),
                    background = Color(0xff191a19),
                    surface = Color(0xff272826),
                    surfaceVariant = Color(0xff373835),
                    onSurface = Color(0xfff7f6ef),
                    onSurfaceVariant = Color(0xffbdbeb6),
                )
            else
                lightColorScheme(
                    primary = Color(0xff9b5516),
                    onPrimary = Color.White,
                    background = paper,
                    surface = Color.White,
                    secondaryContainer = Color(0xfff8eada),
                    onSecondaryContainer = Color(0xff894610),
                    surfaceVariant = Color(0xffebeae5),
                    onSurface = Color(0xff252521),
                    onSurfaceVariant = Color(0xff716f67),
                )
        val landing = s.page == 0 && s.mode == 0
        val surface = if (s.liquid) GlassSurface.LIQUID else GlassSurface.FROSTED
        SideEffect {
            GlassConfig.setTheme(dark, surface)
            window.statusBarColor = (if (landing) Color(0xff30251c) else colors.background).toArgb()
            window.navigationBarColor = colors.background.toArgb()
            val bars = WindowCompat.getInsetsController(window, window.decorView)
            bars.isAppearanceLightStatusBars = !dark && !landing
            bars.isAppearanceLightNavigationBars = !dark
            if (s.dialog == "pair") window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
            else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
        MaterialTheme(colorScheme = colors) {
            BackHandler(s.page != 0 || s.focus.isNotEmpty()) {
                if (s.page != 0) s.page = 0 else s.focus = ""
            }
            Surface(
                Modifier.fillMaxSize(),
                color = colors.background,
                contentColor = colors.onSurface,
            ) {
                Box(Modifier.fillMaxSize()) {
                    key(s.page) {
                        val scroll = rememberScrollState()
                        Column(
                            Modifier.align(Alignment.TopCenter)
                                .widthIn(max = 840.dp)
                                .fillMaxWidth()
                                .verticalScroll(scroll)
                                .padding(bottom = 112.dp)
                        ) {
                            if (s.page != 0)
                                Row(
                                    Modifier.fillMaxWidth().padding(20.dp, 20.dp, 20.dp, 12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        pages[s.page],
                                        fontSize = 29.sp,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier.weight(1f),
                                    )
                                    SmallAction("refresh-cw", "刷新") { s.refresh() }
                                }
                            when (s.page) {
                                0 -> HomePage(s)
                                1 -> ScenesPage(s)
                                2 -> AssistantPage(s, scroll)
                                3 -> ActivityPage(s)
                                4 -> SettingsPage(s)
                            }
                        }
                    }
                    if (s.busy) LinearProgressIndicator(Modifier.fillMaxWidth().height(2.dp))
                    val ime = WindowInsets.ime.getBottom(LocalDensity.current) > 0
                    if (!ime) {
                        Box(
                            Modifier.align(Alignment.BottomCenter)
                                .fillMaxWidth()
                                .height(106.dp)
                                .background(
                                    Brush.verticalGradient(
                                        0f to Color.Transparent,
                                        .31f to colors.background.copy(alpha = .97f),
                                        1f to colors.background,
                                    )
                                )
                        )
                        val manager =
                            LocalContext.current.getSystemService(
                                android.view.accessibility.AccessibilityManager::class.java
                            )
                        if (
                            LocalDensity.current.fontScale > 1.3f ||
                                manager.isTouchExplorationEnabled
                        ) {
                            NavigationBar(Modifier.align(Alignment.BottomCenter)) {
                                pages.forEachIndexed { i, name ->
                                    NavigationBarItem(
                                        s.page == i,
                                        { s.page = i },
                                        { Glyph(pageIcons[i]) },
                                        label = { Text(name) },
                                    )
                                }
                            }
                        } else
                            AndroidView(
                                factory = { context ->
                                    GlassTabBar(context).apply {
                                        items =
                                            listOf(
                                                    GlassIconType.HOME,
                                                    GlassIconType.LAYERS,
                                                    GlassIconType.SPARKLE,
                                                    GlassIconType.BELL,
                                                    GlassIconType.SLIDERS,
                                                )
                                                .mapIndexed { i, icon ->
                                                    GlassTabItem(pages[i], icon)
                                                }
                                        onTabSelected = { s.page = it }
                                    }
                                },
                                modifier =
                                    Modifier.align(Alignment.BottomCenter)
                                        .widthIn(max = 510.dp)
                                        .fillMaxWidth()
                                        .height(96.dp),
                                update = { bar ->
                                    bar.surface = surface
                                    bar.selectedIndex = s.page
                                    bar.invalidate()
                                },
                            )
                    }
                    HomeDialogs(s)
                }
            }
        }
    }
}

@Composable
internal fun Glyph(key: String, size: Int = 20, color: Color = LocalContentColor.current) {
    val icons = vectors.current
    val path =
        remember(key) {
            PathParser.createPathFromPathData(icons.optString(key, icons.getString("house")))
                .asComposePath()
        }
    Canvas(Modifier.size(size.dp)) {
        val factor = this.size.width / 24
        drawContext.canvas.save()
        drawContext.canvas.scale(factor, factor)
        drawPath(path, color, style = Stroke(1.85f, cap = StrokeCap.Round, join = StrokeJoin.Round))
        drawContext.canvas.restore()
    }
}

@Composable
internal fun SmallAction(icon: String, label: String, glass: Boolean = false, click: () -> Unit) {
    Box(
        Modifier.size(42.dp)
            .clip(CircleShape)
            .background(if (glass) Color.White.copy(.19f) else panel)
            .border(1.dp, Color.White.copy(if (glass) .35f else .08f), CircleShape)
            .clickable(onClick = click)
            .semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) {
        Glyph(icon, 20, if (glass) Color.White else ink)
    }
}

@Composable
internal fun Section(title: String, more: String = "", click: () -> Unit = {}) {
    Row(
        Modifier.fillMaxWidth().padding(top = 12.dp, bottom = 8.dp).heightIn(min = 33.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            title,
            fontSize = 19.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.weight(1f),
        )
        if (more.isNotEmpty())
            Text(
                more,
                color = accent,
                fontSize = 14.sp,
                modifier = Modifier.clickable(onClick = click).padding(5.dp),
            )
    }
}

@Composable
internal fun Panel(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(panel).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        content = content,
    )
}

@Composable
internal fun Small(text: String) = Text(text, color = muted, fontSize = 13.sp, lineHeight = 19.sp)

@Composable
internal fun Chip(text: String, selected: Boolean = false, click: () -> Unit) {
    Text(
        text,
        fontSize = 14.sp,
        fontWeight = FontWeight.Medium,
        color = if (selected) panel else ink,
        modifier =
            Modifier.clip(CircleShape)
                .background(if (selected) ink else soft)
                .clickable(onClick = click)
                .padding(15.dp, 9.dp),
    )
}

@Composable
internal fun Choices(values: List<String>, selected: String, change: (String) -> Unit) {
    Row(
        Modifier.horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        values.forEach { v -> Chip(v, v == selected) { change(v) } }
    }
}
