package com.alllink.home.scan

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.pm.PackageManager
import android.graphics.*
import android.hardware.*
import android.hardware.camera2.*
import android.os.Handler
import android.os.Looper
import android.view.*
import kotlin.math.*

/** Both inputs exist only while the user has the viewfinder in the foreground. */
internal class ScanCamera(private val host: Activity, private val view: TextureView,
                          private val failure: (String) -> Unit, private val update: (Attitude) -> Unit) :
    TextureView.SurfaceTextureListener, SensorEventListener {
    private val sensors = host.getSystemService(SensorManager::class.java)
    private val manager = host.getSystemService(CameraManager::class.java)
    private val handler = Handler(Looper.getMainLooper())
    private var device: CameraDevice? = null
    private var preview: CameraCaptureSession? = null
    private var target: Surface? = null
    private var generation = 0
    private var active = false
    private var frameTime = 0L
    private var poseTime = 0L
    private var pose: Attitude? = null
    private var imageWidth = 0
    private var imageHeight = 0
    private var sensorAngle = 0
    private var uncroppedFocal = 0.0
    var focal = 0.0
        private set
    private val sensor get() = sensors.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR)
        ?: sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)

    fun start() {
        if (active) return
        val input = sensor
        if (input == null || !sensors.registerListener(this,input,SensorManager.SENSOR_DELAY_GAME)) {
            failure("没有可用的旋转传感器。请检查系统的传感器权限。")
            return
        }
        active = true
        view.surfaceTextureListener = this
        if (view.isAvailable) view.surfaceTexture?.let { open(it) }
    }

    fun stop() {
        active = false
        sensors.unregisterListener(this)
        view.surfaceTextureListener = null
        closeCamera()
    }

    private fun closeCamera() {
        generation++
        pose = null
        frameTime = 0
        preview?.close()
        device?.close()
        target?.release()
        preview = null
        device = null
        target = null
    }

    private fun rotation() = view.display?.rotation ?: Surface.ROTATION_0

    // TextureView handles sensor orientation, then stretches the result to
    // the view. Undo that stretch and centre-crop without moving the reticle.
    private fun fit() {
        if (imageWidth == 0 || view.width == 0 || view.height == 0) return
        val degrees = rotation()*90
        val swapped = (sensorAngle-degrees+360)%180 == 90
        val w = if (swapped) imageHeight else imageWidth
        val h = if (swapped) imageWidth else imageHeight
        val scale = max(view.width.toFloat()/w, view.height.toFloat()/h)
        focal = uncroppedFocal*scale
        val cx = view.width/2f
        val cy = view.height/2f
        view.setTransform(Matrix().apply {
            setScale((if (degrees%180==90) h else w)*scale/view.width,
                     (if (degrees%180==90) w else h)*scale/view.height,cx,cy)
            postRotate(-degrees.toFloat(),cx,cy)
        })
    }

    @SuppressLint("MissingPermission")
    private fun open(texture: SurfaceTexture) {
        if (!active || host.checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) return
        val token = ++generation
        fun fail() {
            if (token == generation) {
                closeCamera()
                failure("后置相机暂不可用。请关闭其他相机应用，检查授权后重试。")
            }
        }
        try {
            val id = manager.cameraIdList.firstOrNull {
                manager.getCameraCharacteristics(it)[CameraCharacteristics.LENS_FACING] == CameraCharacteristics.LENS_FACING_BACK
            } ?: return fail()
            val c = manager.getCameraCharacteristics(id)
            sensorAngle = c[CameraCharacteristics.SENSOR_ORIENTATION] ?: 90
            val sizes = c[CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP]
                ?.getOutputSizes(SurfaceTexture::class.java) ?: return fail()
            val size = sizes.filter { it.width in 640..1920 && it.height <= 1440 }
                .maxByOrNull { it.width * it.height } ?: sizes.minByOrNull { it.width } ?: return fail()
            imageWidth = size.width
            imageHeight = size.height
            val lens = c[CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS]?.firstOrNull()?.toDouble()
            val sensor = c[CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE]
            uncroppedFocal = if (lens != null && sensor != null && sensor.width > 0 && sensor.height > 0)
                lens*max(imageWidth/sensor.width,imageHeight/sensor.height) else imageWidth*.85
            texture.setDefaultBufferSize(imageWidth,imageHeight)
            fit()
            val surface = Surface(texture)
            target = surface
            manager.openCamera(id,object: CameraDevice.StateCallback() {
                override fun onOpened(camera: CameraDevice) {
                    if (token != generation) { camera.close(); return }
                    device = camera
                    try {
                        val request = camera.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply {
                            addTarget(surface)
                            if (c[CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES]?.contains(
                                    CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE) == true)
                                set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE)
                        }.build()
                        @Suppress("DEPRECATION")
                        camera.createCaptureSession(listOf(surface),object: CameraCaptureSession.StateCallback() {
                            override fun onConfigured(session: CameraCaptureSession) {
                                if (token != generation) { session.close(); return }
                                preview = session
                                try { session.setRepeatingRequest(request,null,handler) } catch (_: Exception) { fail() }
                            }
                            override fun onConfigureFailed(session: CameraCaptureSession) = fail()
                        },handler)
                    } catch (_: Exception) { fail() }
                }
                override fun onDisconnected(camera: CameraDevice) { camera.close(); fail() }
                override fun onError(camera: CameraDevice, code: Int) { camera.close(); fail() }
            },handler)
        } catch (_: Exception) { fail() }
    }

    override fun onSurfaceTextureAvailable(surface: SurfaceTexture, width: Int, height: Int) = open(surface)
    override fun onSurfaceTextureSizeChanged(surface: SurfaceTexture,width:Int,height:Int) = fit()
    override fun onSurfaceTextureDestroyed(surface: SurfaceTexture): Boolean { closeCamera(); return true }
    override fun onSurfaceTextureUpdated(surface: SurfaceTexture) { frameTime = System.nanoTime() }
    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
    override fun onSensorChanged(event: SensorEvent) {
        if (!active || preview == null || frameTime == 0L) return
        val raw = FloatArray(9)
        SensorManager.getRotationMatrixFromVector(raw,event.values)
        val axes = when(rotation()) {
            Surface.ROTATION_90 -> SensorManager.AXIS_Y to SensorManager.AXIS_MINUS_X
            Surface.ROTATION_180 -> SensorManager.AXIS_MINUS_X to SensorManager.AXIS_MINUS_Y
            Surface.ROTATION_270 -> SensorManager.AXIS_MINUS_Y to SensorManager.AXIS_X
            else -> null
        }
        val m = if (axes == null) raw else FloatArray(9).apply {
            SensorManager.remapCoordinateSystem(raw,axes.first,axes.second,this)
        }
        if (m.any { !it.isFinite() }) return
        poseTime = System.nanoTime()
        val next = Attitude(DoubleArray(9) { m[it].toDouble() })
        pose = next
        if (current() != null) update(next)
    }

    fun current(): Attitude? {
        val now = System.nanoTime()
        return pose?.takeIf { active && now-poseTime < 450_000_000L && now-frameTime < 650_000_000L }
    }

    fun photograph(name: String): Pair<Picture,Bitmap>? {
        val direction = current() ?: return null
        val scale = min(1.0,1600.0/max(view.width,view.height))
        val bitmap = view.getBitmap((view.width*scale).toInt(),(view.height*scale).toInt()) ?: return null
        return Picture(name,direction,bitmap.width,bitmap.height,focal*scale,System.currentTimeMillis()) to bitmap
    }
}
