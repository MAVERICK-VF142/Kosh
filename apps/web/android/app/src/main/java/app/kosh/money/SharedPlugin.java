package app.kosh.money;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Rect;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.util.Log;
import androidx.activity.result.ActivityResult;
import androidx.core.content.IntentCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Receives what other apps share with Kosh and hands its text to the page as "shared" events.
 * Pictures are read here, on the phone. They are never copied, kept or sent anywhere.
 */
@CapacitorPlugin(name = "Shared")
public class SharedPlugin extends Plugin {

    private static final int MOST = 10;

    @Override
    public void load() {
        take(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        take(intent);
    }

    private void take(Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        // Reopening Kosh from recent apps repeats the old share.
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        List<Uri> pictures = new ArrayList<>();
        if (Intent.ACTION_SEND.equals(intent.getAction())) {
            Uri one = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class);
            if (one != null) pictures.add(one);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())) {
            List<Uri> many = IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri.class);
            if (many != null) pictures.addAll(many);
        } else {
            return;
        }
        CharSequence extra = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        String text = extra == null ? "" : extra.toString();
        // Some apps put the picture only here. With text, it's just a small preview.
        ClipData clip = intent.getClipData();
        for (int i = 0; text.isEmpty() && pictures.isEmpty() && clip != null && i < clip.getItemCount(); i++) {
            if (clip.getItemAt(i).getUri() != null) pictures.add(clip.getItemAt(i).getUri());
        }
        intent.setAction(Intent.ACTION_MAIN); // taken: not again if this screen is rebuilt
        if (pictures.isEmpty()) {
            tell(text);
            return;
        }
        readAll(pictures, text);
    }

    /** `text` came with the picture, for when nothing can be read from it. */
    private void read(Uri picture, String text) {
        // Another app must not be able to make Kosh open Kosh's own files.
        String own = getContext().getPackageName();
        String from = picture.getAuthority();
        if (!ContentResolver.SCHEME_CONTENT.equals(picture.getScheme()) || from == null || from.contains(own)) {
            tell(text);
            return;
        }
        try {
            if ("application/pdf".equals(getContext().getContentResolver().getType(picture))) {
                Bitmap page = firstPage(picture);
                read(InputImage.fromBitmap(page, 0), text, "a PDF with no writing Kosh could find", null, page);
            } else {
                InputImage image = InputImage.fromFilePath(getContext(), picture);
                read(image, text, "a picture of " + image.getWidth() + " by " + image.getHeight() + " with no writing Kosh could find", picture, null);
            }
        } catch (Exception | OutOfMemoryError unreadable) {
            unread(unreadable, text);
        }
    }

    /** `again` is the picture, when there are still other ways to look at it. */
    private void read(InputImage image, String text, String about, Uri again, Bitmap seen) {
        TextRecognizer reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        reader
            .process(image)
            .addOnSuccessListener(result -> {
                if (!result.getText().trim().isEmpty()) tell(inOrder(result, seen != null ? seen : pixels(again, image)));
                else if (again != null) readOnPaper(again, text, about);
                else tell(text, about);
            })
            .addOnFailureListener(error -> unread(error, text))
            .addOnCompleteListener(done -> reader.close());
    }

    /** A picture without a background looks empty: its text is drawn on black and on white, one above the other. */
    private void readOnPaper(Uri picture, String text, String about) {
        try (InputStream file = getContext().getContentResolver().openInputStream(picture)) {
            Bitmap seen = BitmapFactory.decodeStream(file);
            if (seen == null) throw new IOException("Not a picture");
            if (seen.getHeight() > 4000 || (!seen.hasAlpha() && seen.getWidth() >= 1000)) {
                tell(text, about);
                return;
            }
            // Small writing is easier to read enlarged.
            if (seen.getWidth() < 1000 && seen.getHeight() <= 2000) seen = Bitmap.createScaledBitmap(seen, seen.getWidth() * 2, seen.getHeight() * 2, true);
            Bitmap paper = Bitmap.createBitmap(seen.getWidth(), seen.getHeight() * 2, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(paper);
            canvas.drawColor(Color.WHITE);
            canvas.drawBitmap(seen, 0, 0, null);
            canvas.clipRect(0, seen.getHeight(), seen.getWidth(), seen.getHeight() * 2);
            canvas.drawColor(Color.BLACK);
            canvas.drawBitmap(seen, 0, seen.getHeight(), null);
            read(InputImage.fromBitmap(paper, 0), text, about, null, paper);
        } catch (Exception | OutOfMemoryError unreadable) {
            unread(unreadable, text);
        }
    }

    private Bitmap firstPage(Uri file) throws IOException {
        try (
            ParcelFileDescriptor open = getContext().getContentResolver().openFileDescriptor(file, "r");
            PdfRenderer pdf = new PdfRenderer(open);
            PdfRenderer.Page page = pdf.openPage(0)
        ) {
            int width = 1440;
            int height = Math.min(4000, width * page.getHeight() / page.getWidth());
            Bitmap paper = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
            paper.eraseColor(Color.WHITE);
            page.render(paper, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
            return paper;
        }
    }

    /** For when Kosh isn't in another app's share list: the person picks the picture here. */
    @PluginMethod
    public void pick(PluginCall call) {
        Intent choose = new Intent(Intent.ACTION_GET_CONTENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("*/*")
            .putExtra(Intent.EXTRA_MIME_TYPES, new String[] { "image/*", "application/pdf" })
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        startActivityForResult(call, choose, "picked");
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        Intent chosen = result.getData();
        List<Uri> pictures = new ArrayList<>();
        if (result.getResultCode() == Activity.RESULT_OK && chosen != null) {
            ClipData many = chosen.getClipData();
            for (int i = 0; many != null && i < many.getItemCount(); i++) pictures.add(many.getItemAt(i).getUri());
            if (pictures.isEmpty() && chosen.getData() != null) pictures.add(chosen.getData());
        }
        readAll(pictures, "");
        if (call != null) call.resolve();
    }

    private void readAll(List<Uri> pictures, String text) {
        if (pictures.isEmpty()) return;
        notifyListeners("reading", new JSObject(), true);
        for (Uri picture : pictures.subList(0, Math.min(MOST, pictures.size()))) read(picture, text);
    }

    private void unread(Throwable why, String text) {
        Log.w("Kosh", "A shared picture couldn't be read", why);
        tell(text, "a file Kosh couldn't open (" + why.getClass().getSimpleName() + ")");
    }

    /** The picture itself, for a second look at its amounts. Null when that isn't possible: then the text stands. */
    private Bitmap pixels(Uri picture, InputImage image) {
        if (picture == null || image.getWidth() > 5000 || image.getHeight() > 5000) return null;
        try (InputStream file = getContext().getContentResolver().openInputStream(picture)) {
            Bitmap seen = BitmapFactory.decodeStream(file);
            return seen != null && seen.getWidth() == image.getWidth() && seen.getHeight() == image.getHeight() ? seen : null;
        } catch (Exception | OutOfMemoryError unreadable) {
            return null;
        }
    }

    private static String withRupee(Text.Line line, Bitmap picture) {
        String text = line.getText();
        if (picture == null) return text;
        for (Text.Element part : line.getElements()) {
            Rect box = part.getBoundingBox();
            String read = part.getText();
            if (box == null || box.height() < 20 || !read.matches("[^\\d₹]?\\d[\\d,.]*")) continue;
            // The sign may have been left out, so look a little further left too.
            int tall = box.height();
            Rect around = new Rect(box.left - tall, box.top - tall / 8, box.right + tall / 10, box.bottom + tall / 8);
            if (!around.intersect(0, 0, picture.getWidth(), picture.getHeight())) continue;
            int[] pixels = new int[around.width() * around.height()];
            picture.getPixels(pixels, 0, around.width(), around.left, around.top, around.width(), around.height());
            String fixed = RupeeSign.fix(read, pixels, around.width(), around.height());
            int at = text.indexOf(read);
            if (at >= 0 && !fixed.equals(read)) text = text.substring(0, at) + fixed + text.substring(at + read.length());
        }
        return text;
    }

    /** Top to bottom, then left to right, one line each. */
    private static String inOrder(Text result, Bitmap picture) {
        List<Text.Line> lines = new ArrayList<>();
        for (Text.TextBlock block : result.getTextBlocks()) lines.addAll(block.getLines());
        lines.removeIf(line -> line.getBoundingBox() == null);
        lines.sort(Comparator.comparingInt(line -> line.getBoundingBox().centerY()));
        List<List<Text.Line>> rows = new ArrayList<>();
        for (Text.Line line : lines) {
            Rect box = line.getBoundingBox();
            List<Text.Line> row = rows.isEmpty() ? null : rows.get(rows.size() - 1);
            Rect before = row == null ? null : row.get(0).getBoundingBox();
            if (before == null || box.centerY() - before.centerY() > Math.min(box.height(), before.height()) / 2) {
                row = new ArrayList<>();
                rows.add(row);
            }
            row.add(line);
        }
        StringBuilder text = new StringBuilder();
        for (List<Text.Line> row : rows) {
            row.sort(Comparator.comparingInt(line -> line.getBoundingBox().left));
            for (Text.Line line : row) text.append(withRupee(line, picture)).append('\n');
        }
        return text.toString();
    }

    private void tell(String text) {
        tell(text, text.trim().isEmpty() ? "nothing Kosh can use" : "");
    }

    /** `about` says what came, for when there is no text to show. */
    private void tell(String text, String about) {
        JSObject data = new JSObject();
        data.put("text", text);
        data.put("about", about);
        notifyListeners("shared", data, true); // kept until the page listens
    }
}
