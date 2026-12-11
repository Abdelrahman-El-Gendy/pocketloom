package dev.pocketloom.companion

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { App(intent.getStringExtra("serverUrl"), intent.getStringExtra("code")) }
    }
}
