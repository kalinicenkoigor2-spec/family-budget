package ru.familybudget.simple;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

/** Opt-in portable backup; never persists a password or key. */
final class BackupCrypto {
 static final int ITERATIONS=600_000, MAX_TEXT=6_000_000, MAX_FILE_BYTES=25_000_000;
 private static final String VERSION="FBENC1";
 private static final byte[] AAD="FamilyBudget/backup/FBENC1".getBytes(StandardCharsets.UTF_8);
 private static final SecureRandom RNG=new SecureRandom();
 private static void password(String p){if(p==null||p.length()<12||p.length()>128)throw new IllegalArgumentException("Пароль от 12 до 128 символов");}
 private static byte[] key(String password,byte[] salt)throws Exception{
  char[] chars=password.toCharArray();PBEKeySpec spec=new PBEKeySpec(chars,salt,ITERATIONS,256);
  try{return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();}
  finally{spec.clearPassword();Arrays.fill(chars,'\0');}
 }
 static String encrypt(String password,String data)throws Exception{
  password(password);if(data==null||data.length()>MAX_TEXT)throw new IllegalArgumentException("Архив слишком большой");
  byte[] salt=new byte[16],iv=new byte[12],raw=data.getBytes(StandardCharsets.UTF_8),key=null;
  RNG.nextBytes(salt);RNG.nextBytes(iv);
  try{
   key=key(password,salt);Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
   c.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,iv));c.updateAAD(AAD);
   Base64.Encoder enc=Base64.getEncoder();return VERSION+"."+enc.encodeToString(salt)+"."+enc.encodeToString(iv)+"."+enc.encodeToString(c.doFinal(raw));
  }finally{Arrays.fill(raw,(byte)0);if(key!=null)Arrays.fill(key,(byte)0);}
 }
 static String decrypt(String password,String envelope)throws Exception{
  password(password);if(envelope==null||envelope.length()>MAX_FILE_BYTES)throw new IllegalArgumentException("Архив слишком большой");
  String[] p=envelope.split("\\.",4);if(p.length!=4||!VERSION.equals(p[0])||p[1].length()!=24||p[2].length()!=16)throw new IllegalArgumentException("Неверный формат");
  Base64.Decoder dec=Base64.getDecoder();byte[] salt=dec.decode(p[1]),iv=dec.decode(p[2]),encrypted=dec.decode(p[3]),key=null,raw=null;
  if(salt.length!=16||iv.length!=12||encrypted.length<16||encrypted.length>MAX_TEXT*3+16)throw new IllegalArgumentException("Неверный формат");
  try{
   key=key(password,salt);Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
   c.init(Cipher.DECRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,iv));c.updateAAD(AAD);raw=c.doFinal(encrypted);
   String json=new String(raw,StandardCharsets.UTF_8);if(json.length()>MAX_TEXT)throw new IllegalArgumentException("Архив слишком большой");
   return json;
  }finally{if(raw!=null)Arrays.fill(raw,(byte)0);if(key!=null)Arrays.fill(key,(byte)0);}
 }
}
