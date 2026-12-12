package local.vc.dailydashboard;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import org.json.*;
import java.io.*;
import java.net.URLConnection;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;
import java.util.zip.*;

public final class DashboardActivity extends Activity {
  static final String HOST="dashboard.local";
  static final String WORKSPACE="Tablet workspace";
  WebView web;
  Path root;
  int pending;
  String pendingContent;
  ValueCallback<Uri[]> logoPicker;
  static final int LOGO=70;
  static final int EXPORT=1, IMPORT=2, BACKUP=3;

  @Override public void onCreate(Bundle state) {
    super.onCreate(state);
    root=getFilesDir().toPath();
    getWindow().setStatusBarColor(0xff0a0a0c);
    getWindow().setNavigationBarColor(0xff0a0a0c);
    FrameLayout layout=new FrameLayout(this);
    layout.setBackgroundColor(0xff0a0a0c);
    layout.setOnApplyWindowInsetsListener((view,insets)->{
      if(android.os.Build.VERSION.SDK_INT>=30){
        android.graphics.Insets bars=insets.getInsets(android.view.WindowInsets.Type.systemBars()|android.view.WindowInsets.Type.displayCutout()|android.view.WindowInsets.Type.ime());
        view.setPadding(bars.left,bars.top,bars.right,bars.bottom);
      }
      return insets;
    });
    web=new WebView(this);
    web.setBackgroundColor(0xff0a0a0c);
    web.getSettings().setJavaScriptEnabled(true);
    web.getSettings().setDomStorageEnabled(true);
    web.getSettings().setAllowFileAccess(false);
    web.getSettings().setAllowContentAccess(false);
    web.getSettings().setUseWideViewPort(true);
    web.getSettings().setLoadWithOverviewMode(true);

    web.setWebViewClient(new WebViewClient(){
      @Override public void onReceivedError(WebView view,WebResourceRequest request,android.webkit.WebResourceError error){
        if(request.isForMainFrame())runOnUiThread(()->new AlertDialog.Builder(DashboardActivity.this).setMessage("Daily Dashboard could not open. Update Android System WebView and retry.").setPositiveButton("OK",(d,w)->finish()).show());
      }
      @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){return true;}
      @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request){
        Uri uri=request.getUrl();String name=uri.getPath();
        if("https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) && name!=null && name.matches("/[a-zA-Z0-9_./-]+") && !name.contains("..")){
          String mime=name.endsWith(".js")?"text/javascript":name.endsWith(".css")?"text/css":name.endsWith(".svg")?"image/svg+xml":name.endsWith(".woff2")?"font/woff2":URLConnection.guessContentTypeFromName(name);
          try{return new WebResourceResponse(mime==null?"application/octet-stream":mime,"UTF-8",getAssets().open("web"+name));}catch(IOException ignored){}
        }
        return new WebResourceResponse("text/plain","UTF-8",404,"Not found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
      }
    });
    web.setWebChromeClient(new WebChromeClient(){
      @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> callback,FileChooserParams params){
        if(logoPicker!=null||pending!=0){callback.onReceiveValue(null);return true;}
        logoPicker=callback;
        try{startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"),LOGO);}
        catch(Exception e){logoPicker=null;callback.onReceiveValue(null);}
        return true;
      }
    });
    web.addJavascriptInterface(new Bridge(),"DashboardNative");
    layout.addView(web,new FrameLayout.LayoutParams(-1,-1));setContentView(layout);
    if(android.os.Build.VERSION.SDK_INT>=30)getWindow().setDecorFitsSystemWindows(false);
    // Leave network loads blocked. The WebView client serves bundled assets locally.
    web.loadUrl("https://"+HOST+"/index.html");
  }

  @Override public void onBackPressed(){web.evaluateJavascript("window.dashboardBeforeBack?.()",null);}
  @Override protected void onPause(){if(web!=null)web.evaluateJavascript("window.dashboardSaveOnPause?.()",null);super.onPause();}
  @Override protected void onDestroy(){if(web!=null){web.removeJavascriptInterface("DashboardNative");web.destroy();}super.onDestroy();}

  static String reply(Object value) throws JSONException{return new JSONObject().put("value",value==null?JSONObject.NULL:value).toString();}
  static String fail(Exception e){try{return new JSONObject().put("error",e.getMessage()==null?e.getClass().getSimpleName():e.getMessage()).put("code",e instanceof NoSuchFileException?"ENOENT":e instanceof FileAlreadyExistsException?"EEXIST":"ANDROID").toString();}catch(JSONException impossible){return "{\"error\":\"Android bridge error\"}";}}
  Path file(String value) throws IOException {
    if(!value.startsWith("/"+WORKSPACE+"/") && !value.equals("/"+WORKSPACE))throw new IOException("Path outside dashboard workspace");
    Path target=root.resolve(value.substring(1)).normalize();
    if(!target.startsWith(root.resolve(WORKSPACE)))throw new IOException("Path outside dashboard workspace");
    return target;
  }
  static void write(Path p,String text,boolean exclusive) throws IOException {
    byte[] bytes=text.getBytes(StandardCharsets.UTF_8);
    try(java.nio.channels.FileChannel out=java.nio.channels.FileChannel.open(p,StandardOpenOption.WRITE,exclusive?StandardOpenOption.CREATE_NEW:StandardOpenOption.CREATE,StandardOpenOption.TRUNCATE_EXISTING)){
      java.nio.ByteBuffer buffer=java.nio.ByteBuffer.wrap(bytes);while(buffer.hasRemaining())out.write(buffer);out.force(true);
    }
  }
  final class Bridge {
    @JavascriptInterface public String storage(String op,String input){
      try {
        JSONArray a=new JSONArray(input);
        if(op.equals("sha256")){
          byte[] hash=MessageDigest.getInstance("SHA-256").digest(a.getString(0).getBytes(StandardCharsets.UTF_8));
          StringBuilder hex=new StringBuilder();for(byte v:hash)hex.append(String.format(Locale.ROOT,"%02x",v&255));return reply(hex.toString());
        }
        Path p=file(a.getString(0));
        switch(op){
          case "read":return reply(new String(Files.readAllBytes(p),StandardCharsets.UTF_8));
          case "write":write(p,a.getString(1),a.optJSONObject(2)!=null && "wx".equals(a.getJSONObject(2).optString("flag")));break;
          case "mkdir":Files.createDirectories(p);break;
          case "rename":Files.move(p,file(a.getString(1)),StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);break;
          case "unlink":Files.delete(p);break;
          case "link":Files.createLink(file(a.getString(1)),p);break;
          case "copy":Files.copy(p,file(a.getString(1)));break;
          case "list":JSONArray list=new JSONArray();try(DirectoryStream<Path> entries=Files.newDirectoryStream(p)){for(Path entry:entries)list.put(new JSONObject().put("name",entry.getFileName().toString()).put("file",Files.isRegularFile(entry)));}return reply(list);
          default:throw new IOException("Unknown storage operation");
        }
        return reply(true);
      }catch(Exception e){return fail(e);}
    }
    @JavascriptInterface public String action(String op,String input){
      try{
        Path alerts=root.resolve("alerts.json");
        switch(op){
          case "listAlerts":return reply(Files.exists(alerts)?new JSONArray(new String(Files.readAllBytes(alerts),StandardCharsets.UTF_8)):new JSONArray());
          case "saveAlerts":JSONArray value=new JSONArray(input);Path temp=root.resolve("alerts.tmp");write(temp,value.toString(),false);Files.move(temp,alerts,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);return reply(value);
          case "clipboardRead":ClipboardManager c=(ClipboardManager)getSystemService(CLIPBOARD_SERVICE);ClipData clip=c.getPrimaryClip();return reply(clip==null||clip.getItemCount()==0?"":clip.getItemAt(0).coerceToText(DashboardActivity.this).toString());
          case "clipboardWrite":((ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Daily Dashboard",input));return reply(true);
          case "openLink":Uri uri=Uri.parse(input);if(!"https".equals(uri.getScheme())&&!"http".equals(uri.getScheme()))throw new IOException("Unsupported link");runOnUiThread(()->{try{startActivity(new Intent(Intent.ACTION_VIEW,uri));}catch(Exception e){new AlertDialog.Builder(DashboardActivity.this).setMessage("No browser is available.").setPositiveButton("OK",null).show();}});return reply(true);
          default:throw new IOException("Unknown operation");
        }
      }catch(Exception e){return fail(e);}
    }
    @JavascriptInterface public void finishActivity(){runOnUiThread(()->finish());}
    @JavascriptInterface public void picker(int id,String kind,String name,String content){runOnUiThread(()->{
      if(pending!=0){respond(id,fail(new IOException("A file dialog is already open")));return;}
      pending=id;pendingContent=content;
      try{
        if(kind.equals("pinLogo")||kind.equals("refreshLogo"))finishPicker(reply(homeShortcut(content,kind.equals("pinLogo"))));
        else if(kind.equals("export")) createDocument(EXPORT,"application/json",name);
        else if(kind.equals("reveal")) createDocument(BACKUP,"application/zip","Daily-Dashboard-workspace.zip");
        else if(kind.equals("workspace")) new AlertDialog.Builder(DashboardActivity.this)
          .setTitle("Tablet workspace").setMessage("Tasks are stored as Markdown on this tablet. Import copies files into this workspace; your original folder is not changed.")
          .setPositiveButton("Import Markdown folder",(d,w)->{try{startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE),IMPORT);}catch(Exception e){finishPicker(fail(e));}})
          .setNegativeButton("Cancel",(d,w)->finishPicker("{\"value\":null}")).setOnCancelListener(d->finishPicker("{\"value\":null}")).show();
        else finishPicker(fail(new IOException("Unknown file dialog")));
      }catch(Exception e){finishPicker(fail(e));}
    });}
  }
  boolean homeShortcut(String logo,boolean request) throws IOException {
    android.content.pm.ShortcutManager manager=getSystemService(android.content.pm.ShortcutManager.class);
    if(manager==null){if(request)throw new IOException("Your launcher does not support pinned shortcuts.");return false;}
    String id="daily-dashboard-personal";
    boolean pinned=manager.getPinnedShortcuts().stream().anyMatch(item->id.equals(item.getId()));
    if(!request&&!pinned)return false;
    android.graphics.drawable.Icon icon=android.graphics.drawable.Icon.createWithResource(this,getApplicationInfo().icon);
    if(!logo.isEmpty()){
      String prefix="data:image/png;base64,";
      if(!logo.startsWith(prefix)||logo.length()>=400000)throw new IOException("Invalid logo");
      byte[] bytes=android.util.Base64.decode(logo.substring(prefix.length()),android.util.Base64.DEFAULT);
      android.graphics.Bitmap bitmap=android.graphics.BitmapFactory.decodeByteArray(bytes,0,bytes.length);
      if(bitmap==null||bitmap.getWidth()>192||bitmap.getHeight()>192)throw new IOException("Could not use the logo");
      icon=android.graphics.drawable.Icon.createWithBitmap(bitmap);
    }
    android.content.pm.ShortcutInfo shortcut=new android.content.pm.ShortcutInfo.Builder(this,id)
      .setShortLabel("Daily Dashboard").setIcon(icon)
      .setIntent(new Intent(this,DashboardActivity.class).setAction(Intent.ACTION_VIEW)).build();
    if(pinned){if(!manager.updateShortcuts(Collections.singletonList(shortcut))&&request)throw new IOException("Shortcut update was unavailable. Try again later.");return true;}
    if(!manager.isRequestPinShortcutSupported()||!manager.requestPinShortcut(shortcut,null))throw new IOException("Your launcher did not accept the shortcut.");
    return true;
  }
  void createDocument(int request,String type,String name){startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE,name),request);}
  void respond(int id,String result){web.evaluateJavascript("window.dashboardNativeResult?.("+id+","+JSONObject.quote(result)+")",null);}
  void finishPicker(String result){int id=pending;pending=0;pendingContent=null;if(id!=0)respond(id,result);}
  @Override protected void onActivityResult(int request,int result,Intent data){
    super.onActivityResult(request,result,data);
    if(request==LOGO){
      ValueCallback<Uri[]> callback=logoPicker;logoPicker=null;
      if(callback!=null){Uri selected=result==RESULT_OK&&data!=null?data.getData():null;callback.onReceiveValue(selected!=null&&"content".equals(selected.getScheme())?new Uri[]{selected}:null);}
      return;
    }
    if(pending==0)return;
    if(result!=RESULT_OK||data==null||data.getData()==null){finishPicker("{\"value\":null}");return;}
    Uri uri=data.getData();String content=pendingContent;
    new Thread(()->{
      String output;
      try{
        switch(request){
          case EXPORT:
            byte[] expected=content.getBytes(StandardCharsets.UTF_8);
            try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){if(out==null)throw new IOException("Could not open export destination");out.write(expected);}
            try(InputStream in=getContentResolver().openInputStream(uri)){if(in==null||!Arrays.equals(expected,readLimited(in,expected.length)))throw new IOException("Could not verify the saved archive. No tasks were cleared.");}
            output=reply(documentName(uri));break;
          case BACKUP: backup(uri);output=reply(documentName(uri));break;
          case IMPORT: importFolder(uri);output=reply(true);break;
          default:throw new IOException("Unknown document action");
        }
      }catch(Exception e){output=fail(e);}String answer=output;runOnUiThread(()->finishPicker(answer));
    }).start();
  }
  String documentName(Uri uri){try(android.database.Cursor c=getContentResolver().query(uri,new String[]{android.provider.OpenableColumns.DISPLAY_NAME},null,null,null)){if(c!=null&&c.moveToFirst())return c.getString(0);}return "Saved on device";}
  void backup(Uri uri) throws IOException {
    Path workspace=root.resolve(WORKSPACE);
    try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
      if(out==null)throw new IOException("Could not open backup destination");
      try(ZipOutputStream zip=new ZipOutputStream(out)){
        if(Files.isDirectory(workspace))try(java.util.stream.Stream<Path> files=Files.walk(workspace)){
          for(Path p:(Iterable<Path>)files.filter(Files::isRegularFile)::iterator){zip.putNextEntry(new ZipEntry(workspace.relativize(p).toString()));Files.copy(p,zip);zip.closeEntry();}
        }
        Path alerts=root.resolve("alerts.json");if(Files.exists(alerts)){zip.putNextEntry(new ZipEntry("alerts.json"));Files.copy(alerts,zip);zip.closeEntry();}
      }
    }
  }
  static byte[] readLimited(InputStream in,int max) throws IOException {
    ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buffer=new byte[8192];int n;
    while((n=in.read(buffer))!=-1){if(out.size()+n>max)throw new IOException("File exceeds the size limit");out.write(buffer,0,n);}return out.toByteArray();
  }
  static final class Document {
    final String id,name,mime;Document(String i,String n,String m){id=i;name=n;mime=m;}
    boolean directory(){return DocumentsContract.Document.MIME_TYPE_DIR.equals(mime);}
  }
  List<Document> children(Uri tree,String parent) throws IOException {
    Uri listing=DocumentsContract.buildChildDocumentsUriUsingTree(tree,parent);
    List<Document> result=new ArrayList<>();
    try(android.database.Cursor c=getContentResolver().query(listing,new String[]{DocumentsContract.Document.COLUMN_DOCUMENT_ID,DocumentsContract.Document.COLUMN_DISPLAY_NAME,DocumentsContract.Document.COLUMN_MIME_TYPE},null,null,null)){
      if(c==null)throw new IOException("Cannot list that folder");while(c.moveToNext())result.add(new Document(c.getString(0),c.getString(1),c.getString(2)));
    }
    return result;
  }
  void importFolder(Uri tree) throws IOException {
    List<Document> docs=children(tree,DocumentsContract.getTreeDocumentId(tree));
    for(Document doc:docs)if(doc.directory()&&doc.name.equals("tasks")){docs=children(tree,doc.id);break;}
    Path staging=Files.createTempDirectory(root,"import-");
    List<Path> staged=new ArrayList<>();long total=0;
    try{
      for(Document doc:docs){
        if(doc.directory()||!doc.name.matches("[^/\\\\\\p{Cntrl}]{1,180}\\.md")||doc.name.startsWith("."))continue;
        if(staged.size()>=1000)throw new IOException("Import is limited to 1,000 Markdown files at a time");
        Uri uri=DocumentsContract.buildDocumentUriUsingTree(tree,doc.id);
        try(InputStream in=getContentResolver().openInputStream(uri)){
          if(in==null)throw new IOException("Cannot read "+doc.name);
          byte[] bytes=readLimited(in,4*1024*1024);total+=bytes.length;
          if(total>64L*1024*1024)throw new IOException("Import exceeds 64 MB");
          Path item=staging.resolve(doc.name);Files.write(item,bytes,StandardOpenOption.CREATE_NEW);staged.add(item);
        }
      }
      if(staged.isEmpty())throw new IOException("No Markdown task files were found");
      Path tasks=root.resolve(WORKSPACE).resolve("tasks");Files.createDirectories(tasks);
      // Import into an empty board only; never silently introduce duplicate task IDs.
      try(DirectoryStream<Path> existing=Files.newDirectoryStream(tasks,"*.md")){if(existing.iterator().hasNext())throw new IOException("Import requires an empty tablet board. Export a backup before replacing a workspace.");}
      Files.move(staging,tasks,StandardCopyOption.ATOMIC_MOVE,StandardCopyOption.REPLACE_EXISTING);
    }finally{for(Path item:staged)Files.deleteIfExists(item);Files.deleteIfExists(staging);}
  }
}
