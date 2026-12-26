package ru.familybudget.simple;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import org.json.JSONObject;

final class LedgerDb extends SQLiteOpenHelper {
 LedgerDb(Context c){super(c,"family-ledger.db",null,2);setWriteAheadLoggingEnabled(true);}
 public void onCreate(SQLiteDatabase d){d.execSQL("CREATE TABLE state (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL, updated INTEGER NOT NULL DEFAULT 0)");}
 public void onUpgrade(SQLiteDatabase d,int old,int now){if(old==1&&now>=2)d.execSQL("ALTER TABLE state ADD COLUMN updated INTEGER NOT NULL DEFAULT 0");else throw new IllegalStateException("Нет пути обновления базы");}
 synchronized String read(){try(Cursor c=getReadableDatabase().rawQuery("SELECT body FROM state WHERE id=1",null)){return c.moveToFirst()?c.getString(0):"";}}
 synchronized void write(String raw)throws Exception{
  if(raw==null||raw.length()>6_000_000)throw new IllegalArgumentException("Слишком большой объём данных");
  JSONObject j=new JSONObject(raw);if(j.optInt("v")!=1||j.optJSONArray("accounts")==null||j.optJSONArray("tx")==null||j.optJSONArray("rules")==null||j.optJSONObject("overrides")==null||j.optJSONObject("settings")==null||j.optJSONArray("goals")==null||j.optJSONArray("loans")==null)throw new IllegalArgumentException("Неверная структура бюджета");
  SQLiteDatabase db=getWritableDatabase();ContentValues v=new ContentValues();v.put("id",1);v.put("body",raw);v.put("updated",System.currentTimeMillis());
  db.beginTransaction();try{if(db.insertWithOnConflict("state",null,v,SQLiteDatabase.CONFLICT_REPLACE)<0)throw new IllegalStateException("Ошибка записи");db.setTransactionSuccessful();}finally{db.endTransaction();}
 }
}
