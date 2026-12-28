package ru.familybudget.simple;
import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.net.Uri;
import android.os.*;
import android.text.InputType;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.concurrent.*;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import org.json.*;

public final class MainActivity extends Activity {
 static final String ENTRY="file:///android_asset/index.html";
 static final int IMP=41, EXP=42, IMPORT_MAX=BackupCrypto.MAX_FILE_BYTES;
 final ExecutorService io=Executors.newSingleThreadExecutor();
 WebView web; FrameLayout rootView; String budgetTheme="system"; LedgerDb db; SharedPreferences pin; String importKind, exportBody; boolean lockOnResume, picker; volatile boolean locked;
 @Override public void onCreate(Bundle b){
  super.onCreate(b);
  db=new LedgerDb(this);pin=getSharedPreferences("app-lock",MODE_PRIVATE);
  if(b!=null)importKind=b.getString("importKind");
  bars();
  if(hasPin())showLocked();else build();
 }
 boolean systemDark(){return (getResources().getConfiguration().uiMode&Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES;}
 boolean chromeDark(){return web!=null&&!locked&&!"system".equals(budgetTheme)?"dark".equals(budgetTheme):systemDark();}
 void bars(){
  boolean dark=chromeDark();int color=dark?0xff1c1e20:0xfff3f3f0;
  if(rootView!=null)rootView.setBackgroundColor(color);
  getWindow().setStatusBarColor(color);getWindow().setNavigationBarColor(color);
  getWindow().getDecorView().setSystemUiVisibility(dark?0:View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);

 }
 @Override public void onConfigurationChanged(Configuration c){super.onConfigurationChanged(c);bars();}
 void build(){
  locked=false;
  if(hasPin())getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
  if(web==null){
   if(!compatibleWebView()){showWebViewUpdate();return;}
   web=new WebView(this);
   WebSettings w=web.getSettings();w.setJavaScriptEnabled(true);w.setDomStorageEnabled(false);w.setAllowFileAccess(false);w.setAllowContentAccess(false);w.setBlockNetworkLoads(true);w.setJavaScriptCanOpenWindowsAutomatically(false);w.setSupportMultipleWindows(false);
   if(Build.VERSION.SDK_INT>=26)w.setSafeBrowsingEnabled(false);
   web.setWebChromeClient(new WebChromeClient());
   web.setWebViewClient(new WebViewClient(){
    @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
    @Override public boolean onRenderProcessGone(WebView v,RenderProcessGoneDetail detail){
     boolean active=web==v;
     if(v.getParent() instanceof android.view.ViewGroup)((android.view.ViewGroup)v.getParent()).removeView(v);
     if(active)web=null;
     v.destroy();
     if(active&&!locked&&!isFinishing()&&!isDestroyed())showRendererRecovery();
     return true;
    }
    @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
     String url=r.getUrl().toString();
     if(!url.startsWith("file:///android_asset/"))return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
     return null;
    }
   });
   web.addJavascriptInterface(new Bridge(),"Local");installView(web);web.loadUrl(ENTRY);
  }else{installView(web);web.onResume();}
 }
 // BigInt and ES2020 syntax require a modern WebView even on Android 8.
 boolean compatibleWebView(){
  android.content.pm.PackageInfo pkg=WebView.getCurrentWebViewPackage();
  if(pkg==null||pkg.versionName==null)return false;
  try{return Integer.parseInt(pkg.versionName.split("[.]",2)[0])>=80;}catch(NumberFormatException e){return false;}
 }
 void showWebViewUpdate(){
  LinearLayout layout=new LinearLayout(this);layout.setOrientation(LinearLayout.VERTICAL);layout.setGravity(Gravity.CENTER_VERTICAL);layout.setPadding(dp(32),dp(28),dp(32),dp(28));
  boolean dark=systemDark();
  TextView title=new TextView(this);title.setText("Обновите Android System WebView");title.setTextSize(25);title.setTextColor(dark?0xffe1e3e4:0xff292e31);layout.addView(title);
  TextView note=new TextView(this);note.setText("Для точных денежных расчётов нужен современный системный WebView. Обновите Android System WebView (или Chrome, если он является системным просмотрщиком) через официальный магазин вашего устройства. Данные бюджета не изменены. Удалять приложение не нужно.");note.setTextSize(16);note.setTextColor(dark?0xffb4b8ba:0xff62696b);note.setPadding(0,dp(12),0,dp(20));layout.addView(note);
  Button retry=new Button(this);retry.setText("Проверить снова");retry.setOnClickListener(v->build());layout.addView(retry);installView(layout);
 }
 void showRendererRecovery(){
  LinearLayout layout=new LinearLayout(this);layout.setOrientation(LinearLayout.VERTICAL);layout.setGravity(Gravity.CENTER_VERTICAL);layout.setPadding(dp(32),dp(28),dp(32),dp(28));
  boolean dark=(getResources().getConfiguration().uiMode&Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES;
  TextView title=new TextView(this);title.setText("Экран бюджета остановился");title.setTextSize(25);title.setTextColor(dark?0xffe1e3e4:0xff292e31);layout.addView(title);
  TextView note=new TextView(this);note.setText("Системный компонент Android WebView завершил работу. Уже сохранённые операции остаются в локальной базе. Несохранённые поля могут быть потеряны. Открой бюджет заново. Если ошибка повторится, обнови Android System WebView.");note.setTextSize(16);note.setTextColor(dark?0xffb4b8ba:0xff62696b);note.setPadding(0,dp(12),0,dp(20));layout.addView(note);
  Button retry=new Button(this);retry.setText("Открыть бюджет заново");retry.setOnClickListener(v->{if(hasPin())showLocked();else build();});layout.addView(retry);
  installView(layout);
 }
 void installView(View content){
  FrameLayout root=new FrameLayout(this);
  boolean dark=(getResources().getConfiguration().uiMode&Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES;
  root.setBackgroundColor(dark?0xff1c1e20:0xfff3f3f0);
  root.addView(content,new FrameLayout.LayoutParams(-1,-1));
  if(Build.VERSION.SDK_INT>=35){
   root.setOnApplyWindowInsetsListener((v,insets)->{
    Insets chrome=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
    Insets ime=insets.getInsets(WindowInsets.Type.ime());
    v.setPadding(chrome.left,chrome.top,chrome.right,Math.max(chrome.bottom,ime.bottom));
    return WindowInsets.CONSUMED;
   });
  }
  setContentView(root);rootView=root;bars();root.requestApplyInsets();
 }
 void secureChange(){if(hasPin())getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);}
 boolean hasPin(){return pin.contains("hash");}
 static byte[] hash(String code,byte[] salt)throws Exception{
  PBEKeySpec s=new PBEKeySpec(code.toCharArray(),salt,210000,256);
  try{return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(s).getEncoded();}finally{s.clearPassword();}
 }
 boolean matches(String code){
  if(!code.matches("[0-9]{6,12}"))return false;
  try{return MessageDigest.isEqual(hash(code,Base64.decode(pin.getString("salt",""),Base64.NO_WRAP)),Base64.decode(pin.getString("hash",""),Base64.NO_WRAP));}catch(Exception e){return false;}
 }
 EditText pinBox(){EditText e=new EditText(this);e.setSingleLine(true);e.setInputType(InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_VARIATION_PASSWORD);e.setHint("PIN, 6–12 цифр");e.setSaveEnabled(false);return e;}
 int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
 void showLocked(){
  locked=true;getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  if(web!=null){web.onPause();if(web.getParent() instanceof android.view.ViewGroup)((android.view.ViewGroup)web.getParent()).removeView(web);}
  LinearLayout layout=new LinearLayout(this);layout.setOrientation(LinearLayout.VERTICAL);layout.setGravity(Gravity.CENTER_VERTICAL);layout.setPadding(dp(32),dp(28),dp(32),dp(28));
  TextView title=new TextView(this);title.setText("Бюджет · ТЕСТ");title.setTextSize(27);layout.addView(title);
  TextView note=new TextView(this);note.setText("Введите PIN, чтобы открыть бюджет");layout.addView(note);
  EditText e=pinBox();layout.addView(e);Button b=new Button(this);b.setText("Открыть");layout.addView(b);installView(layout);
  b.setOnClickListener(v->{long now=System.currentTimeMillis(),until=pin.getLong("blocked",0);if(until>now){note.setText("Повторите через "+((until-now+999)/1000)+" сек.");return;}String entered=e.getText().toString();e.setText("");if(matches(entered)){pin.edit().remove("attempts").remove("blocked").apply();((android.view.inputmethod.InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(e.getWindowToken(),0);build();}
   else {int n=pin.getInt("attempts",0)+1;long wait=n<4?0: Math.min(300000L,5000L*(1L<<Math.min(6,n-4)));pin.edit().putInt("attempts",n).putLong("blocked",now+wait).commit();note.setText(wait==0?"Неверный PIN":"Неверный PIN. Подождите "+(wait/1000)+" сек.");}});
 }
 void pinDialog(){
  if(locked)return;
  if(hasPin()){
   EditText old=pinBox();AlertDialog d=new AlertDialog.Builder(this).setTitle("Отключить защиту PIN?").setView(old).setNegativeButton("Отмена",null).setPositiveButton("Отключить",null).create();
   d.setOnShowListener(v->d.getButton(-1).setOnClickListener(w->{long now=System.currentTimeMillis(),until=pin.getLong("blocked",0);if(until>now){old.setError("Повторите позже");return;}if(!matches(old.getText().toString())){int n=pin.getInt("attempts",0)+1;pin.edit().putInt("attempts",n).putLong("blocked",n<4?0:now+Math.min(300000L,5000L*(1L<<Math.min(6,n-4)))).commit();old.setError("Неверный PIN");return;}pin.edit().clear().commit();secureChange();d.dismiss();toast("PIN отключён");refreshPin();}));d.show();
  }else{
   LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);l.setPadding(dp(22),0,dp(22),0);EditText one=pinBox(),two=pinBox();two.setHint("Повторите PIN");l.addView(one);l.addView(two);
   AlertDialog d=new AlertDialog.Builder(this).setTitle("Защитить бюджет").setMessage("Запомните PIN: восстановить его нельзя. Обычные JSON-копии не зашифрованы; для защиты выберите отдельную защищённую копию.").setView(l).setNegativeButton("Отмена",null).setPositiveButton("Сохранить",null).create();
   d.setOnShowListener(v->d.getButton(-1).setOnClickListener(w->{String a=one.getText().toString(),b=two.getText().toString();if(!a.matches("[0-9]{6,12}")){one.setError("Нужно от 6 до 12 цифр");return;}if(!a.equals(b)){two.setError("PIN не совпадают");return;}try{byte[] salt=new byte[32];new SecureRandom().nextBytes(salt);if(!pin.edit().putString("salt",Base64.encodeToString(salt,Base64.NO_WRAP)).putString("hash",Base64.encodeToString(hash(a,salt),Base64.NO_WRAP)).commit())throw new IOException();secureChange();d.dismiss();toast("PIN включён");refreshPin();}catch(Exception ex){toast("Не удалось сохранить PIN");}}));d.show();
  }
 }
 void refreshPin(){js("if(window.pinChanged)window.pinChanged()");}
 void toast(String s){Toast.makeText(this,s,Toast.LENGTH_SHORT).show();}
 void js(String s){if(web!=null&&!locked)web.evaluateJavascript(s,null);}
 void status(String s){js("if(window.fileStatus)window.fileStatus("+JSONObject.quote(s)+")");toast(s);}
 @Override protected void onPause(){super.onPause();lockOnResume=hasPin()&&!picker;}
 @Override protected void onResume(){super.onResume();if(lockOnResume&&hasPin()&&!locked)showLocked();lockOnResume=false;if(!locked&&web!=null)js("if(window.onAndroidResume)window.onAndroidResume()");}
 @Override public void onBackPressed(){if(picker||locked||web==null){super.onBackPressed();return;}web.evaluateJavascript("window.onAndroidBack ? window.onAndroidBack() : false",x->{if(!"true".equals(x))super.onBackPressed();});}
 @Override protected void onSaveInstanceState(Bundle b){super.onSaveInstanceState(b);b.putString("importKind",importKind);}
 @Override protected void onDestroy(){super.onDestroy();if(web!=null){web.removeJavascriptInterface("Local");web.destroy();}io.shutdown();}
 final class Bridge {
  @JavascriptInterface public void refreshPayrollCalendar(boolean manual){
   if(locked)return;
   final long now=System.currentTimeMillis();
   final SharedPreferences cache=getSharedPreferences("payroll-calendar-refresh",MODE_PRIVATE);
   if(!manual&&now-cache.getLong("last",0)<86400000L&&now>=cache.getLong("last",0))return;
   io.execute(()->{
    String result="";HttpURLConnection conn=null;
    try{
     // Fixed public data endpoint: no account, identifiers, ledger or query parameters.
     conn=(HttpURLConnection)new URL("https://raw.githubusercontent.com/kalinicenkoigor2-spec/family-budget/qa/payroll-calendar-20261228/calendar/production.json").openConnection();
     conn.setConnectTimeout(5000);conn.setReadTimeout(5000);conn.setInstanceFollowRedirects(false);
     conn.setRequestProperty("Accept","application/json");
     if(conn.getResponseCode()!=200)throw new IOException("Calendar HTTP");
     try(InputStream in=conn.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
      byte[] buf=new byte[4096];int n;while((n=in.read(buf))!=-1){if(out.size()+n>100000)throw new IOException("Calendar too large");out.write(buf,0,n);}
      result=new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8)).toString();
     }
     cache.edit().putLong("last",now).apply();
    }catch(Exception ignored){}finally{if(conn!=null)conn.disconnect();}
    final String data=result;
    runOnUiThread(()->{if(!locked&&web!=null&&!isFinishing()&&!isDestroyed())web.evaluateJavascript("window.onPayrollCalendar("+JSONObject.quote(data)+","+manual+")",null);});
   });
  }
  @JavascriptInterface public String load(){if(locked)return "";try{return db.read();}catch(Exception e){return "!Ошибка чтения локальной базы";}}
  @JavascriptInterface public String save(String s){if(locked)return "Бюджет заблокирован";try{db.write(s);return "";}catch(Exception e){return "Не удалось записать бюджет";}}
  @JavascriptInterface public void setTheme(String theme){if(!"light".equals(theme)&&!"dark".equals(theme)&&!"system".equals(theme))return;runOnUiThread(()->{if(!locked&&web!=null&&!theme.equals(budgetTheme)){budgetTheme=theme;bars();}});}
  @JavascriptInterface public boolean pinStatus(){return hasPin();}
  @JavascriptInterface public void configurePin(){runOnUiThread(()->pinDialog());}
  @JavascriptInterface public void requestNotifications(){runOnUiThread(()->{if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},55);else toast("Уведомления разрешены");});}
  @JavascriptInterface public void scheduleReminders(String data){if(locked||data==null||data.length()>500_000)return;try{JSONArray a=new JSONArray(data);if(a.length()>3000)return;Reminder.prefs(MainActivity.this).edit().putString("list",data).apply();Reminder.schedule(MainActivity.this);}catch(Exception ignored){}}
  @JavascriptInterface public void importFile(String kind){if(!"csv".equals(kind)&&!"json".equals(kind)&&!"fbk".equals(kind))return;runOnUiThread(()->{if(locked||picker)return;importKind=kind;picker=true;Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");try{startActivityForResult(i,IMP);}catch(ActivityNotFoundException e){picker=false;status("Нет системного приложения «Файлы»");}});}
  @JavascriptInterface public String encryptBackup(String password,String body){if(locked)return "";try{return BackupCrypto.encrypt(password,body);}catch(Exception e){return "";}}
  @JavascriptInterface public String decryptBackup(String password,String body){if(locked)return "";try{return BackupCrypto.decrypt(password,body);}catch(Exception e){return "";}}
  @JavascriptInterface public void exportFile(String kind,String body){if(!"csv".equals(kind)&&!"json".equals(kind)&&!"fbk".equals(kind))return;if(body==null||body.length()>IMPORT_MAX||body.getBytes(StandardCharsets.UTF_8).length>IMPORT_MAX){runOnUiThread(()->status("Архив слишком большой для сохранения"));return;}runOnUiThread(()->{if(locked||picker)return;exportBody=body;picker=true;Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(kind.equals("json")?"application/json":kind.equals("fbk")?"application/octet-stream":"text/csv").putExtra(Intent.EXTRA_TITLE,"Семейный-бюджет-ТЕСТ-"+java.time.LocalDate.now()+"."+kind);try{startActivityForResult(i,EXP);}catch(ActivityNotFoundException e){picker=false;exportBody=null;status("Нет системного приложения «Файлы»");}});}
 }
 @Override protected void onActivityResult(int request,int result,Intent i){
  super.onActivityResult(request,result,i);if(request!=IMP&&request!=EXP)return;picker=false;
  final String export=exportBody;exportBody=null;final String kind=importKind;importKind=null;
  if(result!=RESULT_OK||i==null||i.getData()==null)return;
  Uri uri=i.getData();
  if(request==EXP&&export==null){status("Не удалось сохранить: откройте экспорт повторно");return;}
  if(request==IMP&&kind==null){status("Откройте импорт повторно");return;}
  io.execute(()->{
   try{
    if(request==EXP){
     try(OutputStream o=getContentResolver().openOutputStream(uri,"wt")){if(o==null)throw new IOException();o.write(export.getBytes(StandardCharsets.UTF_8));}
     runOnUiThread(()->status("Файл сохранён в выбранную папку"));
    }else{
     ByteArrayOutputStream b=new ByteArrayOutputStream();try(InputStream in=getContentResolver().openInputStream(uri)){if(in==null)throw new IOException();byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){if(b.size()+n>IMPORT_MAX)throw new IOException();b.write(buf,0,n);}}
     String data=new String(b.toByteArray(),StandardCharsets.UTF_8);
     runOnUiThread(()->js("if(window.receiveFile)window.receiveFile("+JSONObject.quote(kind)+","+JSONObject.quote(data)+")"));
    }
   }catch(Exception e){runOnUiThread(()->status("Не удалось открыть или сохранить файл. Проверьте формат и размер."));}
  });
 }
}
