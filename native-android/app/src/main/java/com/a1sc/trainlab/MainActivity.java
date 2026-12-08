package com.a1sc.trainlab;
import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.webkit.*;
import android.view.*;
import android.widget.FrameLayout;
import android.graphics.Insets;
import androidx.webkit.WebViewAssetLoader;
import java.io.ByteArrayInputStream;
public final class MainActivity extends Activity {
 private WebView web;
 private ValueCallback<Uri[]> picker;
 private static final String HOST="appassets.androidplatform.net";
 private static final String HOME="https://"+HOST+"/assets/index.html";
 private boolean local(Uri u){return "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && u.getPort()==-1 && u.getPath()!=null && u.getPath().startsWith("/assets/");}
 private void external(Uri u){if(!"https".equals(u.getScheme()) && !"http".equals(u.getScheme()) && !"whatsapp".equals(u.getScheme()))return;try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(ActivityNotFoundException e){android.widget.Toast.makeText(this,"No compatible app installed",0).show();}}
 @Override public void onCreate(Bundle b){super.onCreate(b);
 FrameLayout content=new FrameLayout(this);content.setBackgroundColor(0xff0c1522);web=new WebView(this);web.setBackgroundColor(0xff0c1522);content.addView(web,new FrameLayout.LayoutParams(-1,-1));
 if(Build.VERSION.SDK_INT>=30){getWindow().setDecorFitsSystemWindows(false);int types=WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout();content.setOnApplyWindowInsetsListener((v,i)->{Insets s=i.getInsets(types);v.setPadding(s.left,s.top,s.right,s.bottom);return new WindowInsets.Builder(i).setInsets(types,Insets.NONE).setInsetsIgnoringVisibility(types,Insets.NONE).build();});}
 setContentView(content);if(Build.VERSION.SDK_INT>=30)content.requestApplyInsets();
 WebViewAssetLoader loader=new WebViewAssetLoader.Builder().addPathHandler("/assets/",new WebViewAssetLoader.AssetsPathHandler(this)).build();
 WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSupportMultipleWindows(false);s.setJavaScriptCanOpenWindowsAutomatically(false);
 web.setWebViewClient(new WebViewClient(){
 @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){WebResourceResponse result=local(r.getUrl())?loader.shouldInterceptRequest(r.getUrl()):null;return result!=null?result:new WebResourceResponse("text/plain","UTF-8",404,"Blocked",java.util.Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
 @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){if(local(r.getUrl()))return false;if(r.isForMainFrame() && "https://jjmadridt.github.io/A1SC-CycleLab-Test/".equals(r.getUrl().toString())){startActivity(new Intent(MainActivity.this,MoveActivity.class));return true;}if(r.isForMainFrame())external(r.getUrl());return true;}
 });
 web.setWebChromeClient(new WebChromeClient(){@Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){if(picker!=null)picker.onReceiveValue(null);picker=cb;try{startActivityForResult(params.createIntent(),42);return true;}catch(Exception e){picker=null;cb.onReceiveValue(null);return true;}}});
 if(b==null||web.restoreState(b)==null)web.loadUrl(HOME);
 }
 @Override protected void onActivityResult(int r,int c,Intent d){super.onActivityResult(r,c,d);if(r==42&&picker!=null){picker.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(c,d));picker=null;}}
 @Override protected void onSaveInstanceState(Bundle b){web.saveState(b);super.onSaveInstanceState(b);}
 @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
 @Override protected void onDestroy(){if(picker!=null)picker.onReceiveValue(null);web.destroy();super.onDestroy();}
}
