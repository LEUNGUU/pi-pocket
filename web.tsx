// The page's side: the app, what moves a phone to it, and its Back button in the composer's footer.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { appView, ChatBubbleIcon, Components, componentOf, pageHold } from "@earendil-works/pi-roam/v1/web";
import { ComposerFooterView } from "@earendil-works/pi-roam/v1/web/transcript";
import { Pocket, pocketRoute } from "./app.tsx";
import { FooterWithBack } from "./back.tsx";
import { PocketApp } from "./contract.ts";
import { chinese, messages } from "./messages.ts";
import { PhoneSwitch } from "./phone-switch.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, [...messages.translations, chinese]);
	appView(self, {
		id: PocketApp,
		title: messages.message("app"),
		icon: ChatBubbleIcon,
		component: Pocket,
		route: pocketRoute,
		chrome: "app",
	});
	pageHold(self, PhoneSwitch);
	self.contribute(Components, [componentOf(ComposerFooterView, FooterWithBack, { replaces: true })]);
});
