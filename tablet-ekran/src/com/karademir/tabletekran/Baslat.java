package com.karademir.tabletekran;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

// Simgeye basınca gözcüyü başlatır; "test" ekiyle hemen ekran koruyucuyu açar.
public class Baslat extends Activity {
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    Gozcu.baslat(this);
    if (getIntent() != null && getIntent().getBooleanExtra("test", false))
      startActivity(new Intent(this, Ekran.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    finish();
  }
}
