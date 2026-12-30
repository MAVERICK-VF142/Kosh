package app.kosh.money;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.graphics.Rect;
import android.net.Uri;
import android.util.Log;
import androidx.core.content.IntentCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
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
        notifyListeners("reading", new JSObject(), true);
        for (Uri picture : pictures.subList(0, Math.min(MOST, pictures.size()))) read(picture, text);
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
        TextRecognizer reader = null;
        try {
            reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
            TextRecognizer used = reader;
            reader
                .process(InputImage.fromFilePath(getContext(), picture))
                .addOnSuccessListener(result -> tell(result.getText().trim().isEmpty() ? text : inOrder(result)))
                .addOnFailureListener(error -> unread(error, text))
                .addOnCompleteListener(done -> used.close());
        } catch (Exception unreadable) {
            if (reader != null) reader.close();
            unread(unreadable, text);
        }
    }

    private void unread(Exception why, String text) {
        Log.w("Kosh", "A shared picture couldn't be read", why);
        tell(text);
    }

    /** Top to bottom, then left to right, one line each. */
    private static String inOrder(Text result) {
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
            for (Text.Line line : row) text.append(line.getText()).append('\n');
        }
        return text.toString();
    }

    private void tell(String text) {
        JSObject data = new JSObject();
        data.put("text", text);
        notifyListeners("shared", data, true); // kept until the page listens
    }
}
