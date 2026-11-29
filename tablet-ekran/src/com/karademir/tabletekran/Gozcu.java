package com.karademir.tabletekran;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;

// Ön planda çalışan gözcü: 1 piksellik görünmez pencereyle her dokunuşu fark eder (ACTION_OUTSIDE).
// eWeLink CAST öndeyken SURE boyunca dokunulmazsa ekran koruyucuyu (Ekran) açar.
public class Gozcu extends Service {
  static final long SURE = 5 * 60 * 1000L;
  static final String CAST = "com.ewelinkcastapp";
  static volatile long son = SystemClock.elapsedRealtime();
  static volatile boolean ekranAcik = false;
  final Handler h = new Handler(Looper.getMainLooper());
  View nokta;

  static void baslat(Context c) {
    Intent i = new Intent(c, Gozcu.class);
    if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
  }

  @Override public IBinder onBind(Intent i) { return null; }

  @Override public void onCreate() {
    super.onCreate();
    NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
    nm.createNotificationChannel(new NotificationChannel("g", "Ekran koruyucu", NotificationManager.IMPORTANCE_MIN));
    startForeground(1, new Notification.Builder(this, "g").setContentTitle("Ekran koruyucu hazır")
        .setSmallIcon(android.R.drawable.ic_lock_idle_alarm).build());
    try {
      WindowManager wm = (WindowManager) getSystemService(WINDOW_SERVICE);
      WindowManager.LayoutParams p = new WindowManager.LayoutParams(1, 1, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
          WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
              | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
          PixelFormat.TRANSLUCENT);
      p.gravity = Gravity.TOP | Gravity.LEFT;
      nokta = new View(this);
      nokta.setOnTouchListener(new View.OnTouchListener() {
        public boolean onTouch(View v, MotionEvent e) { son = SystemClock.elapsedRealtime(); return false; }
      });
      wm.addView(nokta, p);
    } catch (Exception e) { /* üstte gösterme izni yoksa yalnız süre sayılır */ }
    h.postDelayed(kontrol, 15000);
  }

  final Runnable kontrol = new Runnable() {
    public void run() {
      try {
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        long bos = SystemClock.elapsedRealtime() - son;
        if (!ekranAcik && pm.isInteractive() && bos >= SURE && CAST.equals(onPaket()))
          startActivity(new Intent(Gozcu.this, Ekran.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
      } catch (Exception e) { }
      h.postDelayed(this, 15000);
    }
  };

  // En son öne gelen uygulama (kullanım erişimi izniyle)
  String onPaket() {
    UsageStatsManager u = (UsageStatsManager) getSystemService(USAGE_STATS_SERVICE);
    long t = System.currentTimeMillis();
    UsageEvents ev = u.queryEvents(t - 6 * 3600 * 1000L, t);
    UsageEvents.Event e = new UsageEvents.Event();
    String p = null;
    while (ev.hasNextEvent()) {
      ev.getNextEvent(e);
      if (e.getEventType() == UsageEvents.Event.MOVE_TO_FOREGROUND) p = e.getPackageName();
    }
    return p;
  }

  @Override public int onStartCommand(Intent i, int f, int id) { return START_STICKY; }
}
