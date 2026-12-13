package com.dkchitfunds

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Build
import android.provider.Settings
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.views.modal.ReactModalHostView
import java.security.MessageDigest

class DeviceIdentityModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "DeviceIdentity"

    @SuppressLint("HardwareIds")
    @ReactMethod
    fun getHardwareId(promise: Promise) {
        try {
            val androidId = Settings.Secure.getString(
                reactContext.contentResolver,
                Settings.Secure.ANDROID_ID
            ) ?: ""
            val rawFingerprint = listOf(
                androidId,
                Build.BRAND,
                Build.MANUFACTURER,
                Build.MODEL,
                Build.BOARD,
                Build.HARDWARE
            ).joinToString("|")

            val digest = MessageDigest.getInstance("SHA-256")
                .digest(rawFingerprint.toByteArray(Charsets.UTF_8))
                .joinToString("") { "%02x".format(it) }

            val cleanBrand = Build.BRAND
                .lowercase()
                .replace(Regex("[^a-z0-9]"), "")
                .ifEmpty { "android" }

            promise.resolve("hw_and_${cleanBrand}_${digest.substring(0, 20)}")
        } catch (e: Exception) {
            promise.reject("DEVICE_ID_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun measureViewOnScreen(reactTag: Int, promise: Promise) {
        UiThreadUtil.runOnUiThread {
            try {
                val uiManager = UIManagerHelper.getUIManagerForReactTag(reactContext, reactTag)
                val view = uiManager?.resolveView(reactTag)
                if (view == null || view.width <= 0 || view.height <= 0) {
                    promise.resolve(null)
                    return@runOnUiThread
                }
                val loc = IntArray(2)
                view.getLocationOnScreen(loc)
                val density = view.resources.displayMetrics.density
                val map = Arguments.createMap().apply {
                    putDouble("x", loc[0] / density.toDouble())
                    putDouble("y", loc[1] / density.toDouble())
                    putDouble("width", view.width / density.toDouble())
                    putDouble("height", view.height / density.toDouble())
                }
                promise.resolve(map)
            } catch (e: Exception) {
                promise.resolve(null)
            }
        }
    }

    private fun findShowingModalHostViews(view: View, out: MutableList<ReactModalHostView>) {
        if (view is ReactModalHostView && view.dialog?.isShowing == true) {
            out.add(view)
        }
        if (view is ViewGroup) {
            for (i in 0 until view.childCount) {
                findShowingModalHostViews(view.getChildAt(i), out)
            }
        }
    }

    @Suppress("DEPRECATION")
    @ReactMethod
    fun setModalNavigationBarDark(isDarkOverlay: Boolean) {
        UiThreadUtil.runOnUiThread {
            try {
                val activity = reactContext.currentActivity ?: return@runOnUiThread
                val modalViews = mutableListOf<ReactModalHostView>()
                findShowingModalHostViews(activity.window.decorView, modalViews)
                for (modalView in modalViews) {
                    val dialogWindow = modalView.dialog?.window ?: continue
                    WindowCompat.setDecorFitsSystemWindows(dialogWindow, false)
                    dialogWindow.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION)
                    dialogWindow.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS)
                    dialogWindow.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        dialogWindow.isNavigationBarContrastEnforced = !isDarkOverlay
                        dialogWindow.isStatusBarContrastEnforced = false
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        val lp = dialogWindow.attributes
                        lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                        dialogWindow.attributes = lp
                    }
                    dialogWindow.statusBarColor = Color.TRANSPARENT
                    dialogWindow.navigationBarColor = Color.TRANSPARENT
                    val controller = WindowInsetsControllerCompat(dialogWindow, dialogWindow.decorView)
                    controller.isAppearanceLightNavigationBars = !isDarkOverlay
                    controller.isAppearanceLightStatusBars = !isDarkOverlay
                    dialogWindow.decorView.requestApplyInsets()
                }
            } catch (_: Exception) {
            }
        }
    }
}
