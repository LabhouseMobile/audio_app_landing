import mixpanel, { Dict } from "mixpanel-browser";

export class MixpanelBrowserAnalyticsProvider {
  constructor(apiKey: string) {
    // The page URL ends in the share id, which is the key to the note.
    mixpanel.init(apiKey, { property_blacklist: ["$current_url"] });
  }

  _trackEvent(event: string, params: Dict) {
    // Send event for each distinct ID
    mixpanel?.track(event, {
      ...params,
    });
  }

  ctaButton(type: CTAButtonType) {
    this._trackEvent("share_link_web_CTA_clicked", { type });
  }

  landingCTAButton() {
    this._trackEvent("landing_page_CTA_clicked", {});
  }
}

type CTAButtonType =
  | "DownloadOnTheAppstore"
  | "GetStarted"
  | "DownloadApp"
  | "DownloadOnThePlaystore";
