package com.karademir.anaekran;

import android.bluetooth.BluetoothAdapter;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/**
 * Bluetooth adini degistirmek icin kucuk alici. Sadece ADB'den (shell) cagrilabilir.
 * Kullanim: am broadcast -n com.karademir.anaekran/.AdAyarla --es ad "Yeni Ad"
 */
public class AdAyarla extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String ad = i.getStringExtra("ad");
        BluetoothAdapter bt = BluetoothAdapter.getDefaultAdapter();
        boolean ok = ad != null && !ad.trim().isEmpty() && bt != null && bt.setName(ad.trim());
        Log.i("AdAyarla", "Bluetooth adi -> " + ad + " : " + ok);
        setResultData(ok ? "TAMAM" : "HATA");
    }
}
