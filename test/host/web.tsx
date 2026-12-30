// What the host bridge does under Radius on a phone: the room for one button before the host's, and the row's place.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { HostPhoneRail } from "@earendil-works/pi-roam/v1/web/chrome";

export default defineFacet((_host, self) => {
	const style = document.documentElement.style;
	style.setProperty("--titlebar-area-y", "0px");
	style.setProperty("--titlebar-area-height", "48px");
	self.contribute(HostPhoneRail, 12);
	pageHold(self, () => (
		<div style={{ position: "fixed", zIndex: 9, left: 52, top: 8, width: 32, height: 32, border: "1px dashed" }} />
	));
});
