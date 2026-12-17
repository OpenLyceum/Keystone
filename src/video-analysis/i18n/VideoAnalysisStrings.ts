/**
 * VideoAnalysisStrings.ts
 *
 * Localized strings of the @openlyceum/keystone video-analysis engine: video transport, marking, tools,
 * graph/table, keyboard help and control names. Host sims keep their own StringManager for the
 * title, screen names, tracked-object names, calculation rows and screen summaries.
 *
 * The engine's JSON files live beside this file so the strings ship with the engine.
 * Add a key to strings_en.json and to every other locale (the `satisfies` lines
 * below fail to compile if a locale is missing a key).
 */
import { LocalizedString } from "scenerystack/chipper";
import stringsEn from "./strings_en.json" with { type: "json" };
import stringsEs from "./strings_es.json" with { type: "json" };
import stringsFr from "./strings_fr.json" with { type: "json" };

// biome-ignore lint/complexity/noVoid: intentional compile-time type assertion
void (stringsFr satisfies typeof stringsEn);
// biome-ignore lint/complexity/noVoid: intentional compile-time type assertion
void (stringsEn satisfies typeof stringsFr);
// biome-ignore lint/complexity/noVoid: intentional compile-time type assertion
void (stringsEs satisfies typeof stringsEn);
// biome-ignore lint/complexity/noVoid: intentional compile-time type assertion
void (stringsEn satisfies typeof stringsEs);

const stringProperties = LocalizedString.getNestedStringProperties({
  en: stringsEn,
  fr: stringsFr,
  es: stringsEs,
});

/** Singleton giving typed access to the engine's localized StringProperties. */
export class VideoAnalysisStrings {
  private static instance: VideoAnalysisStrings | null = null;

  private constructor() {
    // Obtain via getInstance().
  }

  public static getInstance(): VideoAnalysisStrings {
    if (VideoAnalysisStrings.instance === null) {
      VideoAnalysisStrings.instance = new VideoAnalysisStrings();
    }
    return VideoAnalysisStrings.instance;
  }

  /** Video stage and transport strings. */
  public getVideo() {
    return stringProperties.video;
  }

  /** Mark Positions panel strings. */
  public getMarking() {
    return stringProperties.marking;
  }

  /** Tools panel and frame-timer strings. */
  public getTools() {
    return stringProperties.tools;
  }

  /** Graph / table / fit strings. */
  public getData() {
    return stringProperties.data;
  }

  /** "Your Readings" panel (values the student reads off the video and types in). */
  public getReadings() {
    return stringProperties.readings;
  }

  /** "Check Your Calculation" box chrome (title, missing-value dash). */
  public getCalculations() {
    return stringProperties.calculations;
  }

  /** Keyboard-help rows shared by every video screen. */
  public getKeyboardHelp() {
    return stringProperties.keyboardHelp;
  }

  /** Accessible names and help text of the engine's controls, and the live details pattern. */
  public getA11yStrings() {
    return stringProperties.a11y;
  }
}
