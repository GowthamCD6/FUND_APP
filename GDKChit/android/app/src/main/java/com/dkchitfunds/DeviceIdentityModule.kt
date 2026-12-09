package com.dkchitfunds

import android.annotation.SuppressLint
import android.os.Build
import android.provider.Settings
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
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
}
