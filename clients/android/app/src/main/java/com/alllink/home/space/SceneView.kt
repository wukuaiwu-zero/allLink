package com.alllink.home.space

import android.content.Context
import android.graphics.SurfaceTexture
import android.view.Surface
import android.view.TextureView
import com.google.android.filament.*
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** Native OpenGL swap chain. Render on gesture or data changes, not every display frame. */
internal class SceneView(context: Context) :
    TextureView(context), TextureView.SurfaceTextureListener {
    private val models by lazy {
        val json = org.json.JSONObject(context.assets.open("meshes.json").bufferedReader().use { it.readText() })
        json.keys().asSequence().associateWith { key ->
            val bytes = android.util.Base64.decode(json.getString(key),android.util.Base64.DEFAULT)
            val data = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
            ShortArray(data.remaining()).also { data.get(it) }
        }
    }
    private var engine: Engine? = null
    private lateinit var renderer: Renderer
    private lateinit var camera: Camera
    private lateinit var scene: Scene
    private lateinit var view: View
    private lateinit var material: Material
    private lateinit var surface: Surface
    private lateinit var swap: SwapChain
    private var cameraId = 0
    private var renderable = 0
    private lateinit var vb: VertexBuffer
    private lateinit var ib: IndexBuffer
    private var model: Plan? = null
    private var projection: Projection? = null
    private var scheduled = false

    init {
        surfaceTextureListener = this
    }

    private val frame = Runnable {
        scheduled = false
        drawFrame()
    }

    private fun schedule() {
        if (engine != null && !scheduled) {
            scheduled = true
            postOnAnimation(frame)
        }
    }

    fun update(p: Projection) {
        projection = p
        schedule()
    }

    private fun buffer(bytes: Int) = ByteBuffer.allocateDirect(bytes).order(ByteOrder.nativeOrder())

    override fun onSurfaceTextureAvailable(t: SurfaceTexture, w: Int, h: Int) {
        Filament.init()
        val e = Engine.create(Engine.Backend.OPENGL)
        engine = e
        surface = Surface(t)
        swap = e.createSwapChain(surface)
        renderer = e.createRenderer()
        renderer.clearOptions =
            Renderer.ClearOptions().apply {
                clear = true
                clearColor = floatArrayOf(.125f, .224f, .23f, 1f)
            }
        val bytes = context.assets.open("plan.filamat").use { it.readBytes() }
        val data =
            buffer(bytes.size).apply {
                put(bytes)
                rewind()
            }
        material = Material.Builder().payload(data, bytes.size).build(e)
        scene = e.createScene()
        cameraId = EntityManager.get().create()
        camera = e.createCamera(cameraId)
        view =
            e.createView().also {
                it.scene = scene
                it.camera = camera
                it.isPostProcessingEnabled = false
                it.viewport = Viewport(0, 0, w, h)
            }
        schedule()
    }

    private fun clearMesh(e: Engine) {
        if (renderable == 0) return
        scene.removeEntity(renderable)
        e.destroyEntity(renderable)
        EntityManager.get().destroy(renderable)
        renderable = 0
        e.destroyVertexBuffer(vb)
        e.destroyIndexBuffer(ib)
        model = null
    }

    private fun load(e: Engine, plan: Plan) {
        clearMesh(e)
        val data = Mesh(plan,models).build()
        val count = data.size / 7
        val vertices =
            buffer(data.size * 4).asFloatBuffer().apply {
                put(data)
                rewind()
            }
        val indices =
            buffer(count * 4).asIntBuffer().apply {
                for (i in 0 until count) put(i)
                rewind()
            }
        vb =
            VertexBuffer.Builder()
                .vertexCount(count)
                .bufferCount(1)
                .attribute(
                    VertexBuffer.VertexAttribute.POSITION,
                    0,
                    VertexBuffer.AttributeType.FLOAT3,
                    0,
                    28,
                )
                .attribute(
                    VertexBuffer.VertexAttribute.COLOR,
                    0,
                    VertexBuffer.AttributeType.FLOAT4,
                    12,
                    28,
                )
                .build(e)
        ib =
            IndexBuffer.Builder()
                .indexCount(count)
                .bufferType(IndexBuffer.Builder.IndexType.UINT)
                .build(e)
        vb.setBufferAt(e, 0, vertices)
        ib.setBuffer(e, indices)
        renderable = EntityManager.get().create()
        RenderableManager.Builder(1)
            .culling(false)
            .castShadows(false)
            .receiveShadows(false)
            .material(0, material.defaultInstance)
            .geometry(0, RenderableManager.PrimitiveType.TRIANGLES, vb, ib)
            .build(e, renderable)
        scene.addEntity(renderable)
        model = plan
    }

    private fun drawFrame() {
        val e = engine ?: return
        val p = projection ?: return
        if (p.plan !== model) load(e, p.plan)
        camera.lookAt(
            128 * p.s * p.cp,
            128 * p.sp,
            128 * p.c * p.cp,
            .0,
            .0,
            .0,
            -p.s * p.sp,
            p.cp,
            -p.c * p.sp,
        )
        val x = p.offset.x
        val y = p.offset.z
        camera.setProjection(
            Camera.Projection.ORTHO,
            -x / p.scale,
            (p.width - x) / p.scale,
            (y - p.height) / p.scale,
            y / p.scale,
            .05,
            300.0,
        )
        if (renderer.beginFrame(swap, System.nanoTime())) {
            renderer.render(view)
            renderer.endFrame()
        } else schedule()
    }

    override fun onSurfaceTextureSizeChanged(t: SurfaceTexture, w: Int, h: Int) {
        if (engine != null) {
            view.viewport = Viewport(0, 0, w, h)
            schedule()
        }
    }

    override fun onSurfaceTextureUpdated(t: SurfaceTexture) {}

    override fun onSurfaceTextureDestroyed(t: SurfaceTexture): Boolean {
        release()
        return true
    }

    fun release() {
        val e = engine ?: return
        removeCallbacks(frame)
        scheduled = false
        clearMesh(e)
        e.destroyView(view)
        e.destroyScene(scene)
        e.destroyCameraComponent(cameraId)
        EntityManager.get().destroy(cameraId)
        e.destroyMaterial(material)
        e.destroyRenderer(renderer)
        e.destroySwapChain(swap)
        e.flushAndWait()
        surface.release()
        e.destroy()
        engine = null
    }
}
