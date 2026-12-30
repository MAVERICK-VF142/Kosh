package app.kosh.money;

import java.util.ArrayList;
import java.util.List;

/**
 * The text reader doesn't know ₹ and writes a 7, another character or nothing. This looks at the shape:
 * ₹ starts with two bars, one under the other, whose ends show at its left edge; no digit does. When the picture and the text don't line up exactly, the text is left as it was.
 */
final class RupeeSign {

    private RupeeSign() {}

    /** `text` is what was read in this part of a picture; the pixels may start a little further left. */
    static String fix(String text, int[] pixels, int width, int height) {
        if (!text.matches("[^\\d₹]?\\d[\\d,.]*") || width < 2 || height < 2) return text;
        boolean[] ink = ink(pixels);
        List<int[]> shapes = shapes(ink, width, height);
        int digits = text.replaceAll("\\D", "").length();
        boolean marked = !Character.isDigit(text.charAt(0));
        if (shapes.size() != digits && shapes.size() != digits + 1) return text;
        if (!isRupee(ink, width, height, shapes.get(0))) return text;
        if (shapes.size() == digits + 1) return "₹" + (marked ? text.substring(1) : text);
        return marked || digits < 2 ? text : "₹" + text.substring(1);
    }

    /** Whatever stands out from the most common brightness. */
    private static boolean[] ink(int[] pixels) {
        int[] light = new int[pixels.length];
        int[] often = new int[32];
        for (int i = 0; i < pixels.length; i++) {
            int p = pixels[i];
            light[i] = (((p >> 16) & 255) * 3 + ((p >> 8) & 255) * 6 + (p & 255)) / 10;
            often[light[i] / 8]++;
        }
        int back = 0;
        for (int i = 1; i < often.length; i++) if (often[i] > often[back]) back = i;
        back = back * 8 + 4;
        int most = 0;
        for (int l : light) most = Math.max(most, Math.abs(l - back));
        boolean[] ink = new boolean[pixels.length];
        for (int i = 0; i < pixels.length; i++) ink[i] = most > 60 && Math.abs(light[i] - back) * 2 > most;
        return ink;
    }

    /** The tall shapes of the last group, left to right, as {start, end}. Commas and dots are too short. */
    private static List<int[]> shapes(boolean[] ink, int width, int height) {
        List<int[]> all = new ArrayList<>(); // start, end, height
        int start = -1;
        for (int x = 0; x <= width; x++) {
            boolean any = false;
            for (int y = 0; x < width && y < height && !any; y++) any = ink[y * width + x];
            if (any && start < 0) start = x;
            if (any || start < 0) continue;
            int top = height;
            int bottom = 0;
            for (int y = 0; y < height; y++) {
                for (int at = start; at < x; at++) {
                    if (!ink[y * width + at]) continue;
                    top = Math.min(top, y);
                    bottom = Math.max(bottom, y);
                }
            }
            all.add(new int[] { start, x, bottom - top + 1 });
            start = -1;
        }
        int tallest = 0;
        for (int[] s : all) tallest = Math.max(tallest, s[2]);
        List<int[]> tall = new ArrayList<>();
        int last = 0;
        for (int[] s : all) {
            if (s[0] - last > tallest * 0.6) tall.clear(); // something else, further left
            last = s[1];
            if (s[2] >= tallest * 0.6) tall.add(s);
        }
        return tallest < 20 ? new ArrayList<>() : tall;
    }

    /** Two bars, one under the other, each across nearly the whole sign, with a gap between them. */
    private static boolean isRupee(boolean[] ink, int width, int height, int[] shape) {
        int across = shape[1] - shape[0];
        int top = -1;
        int bottom = 0;
        double[] filled = new double[height];
        for (int y = 0; y < height; y++) {
            int count = 0;
            for (int x = shape[0]; x < shape[1]; x++) if (ink[y * width + x]) count++;
            filled[y] = (double) count / across;
            if (count == 0) continue;
            if (top < 0) top = y;
            bottom = y;
        }
        int tall = bottom - top + 1;
        int bars = 0;
        boolean inBar = false;
        double gap = 1;
        for (int y = top; y < top + tall * 0.5; y++) {
            if (filled[y] >= 0.8 && !inBar) {
                if (bars == 0 && y > top + tall * 0.12) return false; // the first is the very top
                if (bars == 1 && gap > 0.65) return false;
                bars++;
                inBar = true;
                gap = 1;
            } else if (filled[y] < 0.7) {
                inBar = false;
                gap = Math.min(gap, filled[y]);
            }
        }
        return bars == 2 && barEnds(ink, width, shape[0] + across / 20, top, tall) == 2 && barEnds(ink, width, shape[0] + across / 10, top, tall) == 2;
    }

    /** Separate strokes in the upper half, near the left edge: a 5 or an 8 has one there. */
    private static int barEnds(boolean[] ink, int width, int x, int top, int tall) {
        int ends = 0;
        for (int y = top; y < top + tall * 0.4; y++) if (ink[y * width + x] && (y == top || !ink[(y - 1) * width + x])) ends++;
        return ends;
    }
}
