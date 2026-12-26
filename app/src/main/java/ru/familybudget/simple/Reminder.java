package ru.familybudget.simple;
import android.app.*;
import android.content.*;
import android.os.Build;
import org.json.*;
import java.time.*;

public final class Reminder extends BroadcastReceiver {
 static final String FIRE="ru.familybudget.simple.REMIND";
 static final String CHANNEL="payments";
 static SharedPreferences prefs(Context c){return c.getSharedPreferences("reminders",Context.MODE_PRIVATE);}
 static void schedule(Context c){
  AlarmManager am=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);
  PendingIntent pi=PendingIntent.getBroadcast(c,52,new Intent(c,Reminder.class).setAction(FIRE),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
  long next=Long.MAX_VALUE, now=System.currentTimeMillis();
  try{JSONArray a=new JSONArray(prefs(c).getString("list","[]"));for(int i=0;i<a.length();i++){JSONObject x=a.getJSONObject(i);LocalDate d=LocalDate.parse(x.getString("date"));int n=x.optInt("remind");if(n<1||n>30)continue;for(int off:new int[]{0,n}){long ms=d.minusDays(off).atTime(9,0).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();if(ms>now&&ms<next)next=ms;}}}catch(Exception ignored){}
  am.cancel(pi);if(next!=Long.MAX_VALUE)am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next,pi);
 }
 public void onReceive(Context c,Intent intent){
  if(FIRE.equals(intent.getAction())){
   NotificationManager nm=c.getSystemService(NotificationManager.class);
   nm.createNotificationChannel(new NotificationChannel(CHANNEL,"Обязательные платежи",NotificationManager.IMPORTANCE_DEFAULT));
   PendingIntent open=PendingIntent.getActivity(c,51,new Intent(c,MainActivity.class),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
   Notification n=new Notification.Builder(c,CHANNEL).setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("Семейный бюджет").setContentText("Проверьте запланированные операции").setContentIntent(open).setAutoCancel(true).setVisibility(Notification.VISIBILITY_SECRET).build();
   try{nm.notify(52,n);}catch(SecurityException ignored){}
  }
  schedule(c);
 }
}
