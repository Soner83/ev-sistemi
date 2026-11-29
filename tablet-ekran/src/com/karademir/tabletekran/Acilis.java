package com.karademir.tabletekran;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

// Tablet açılınca / uygulama güncellenince gözcüyü başlatır.
public class Acilis extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) { Gozcu.baslat(c); }
}
