import { useEffect, useState } from "react";
import { WebviewApi } from "../../../utils/types";

interface Props {
	webviewApi: WebviewApi;
	// Changes whenever the app theme changes
	themeKey: string;
}

export default (props:Props) => {
	const [isDarkMode, setIsDarkMode] = useState(false);

	useEffect(() => {
		let cancelled = false;

		const fn = async () => {
			const shouldUseDarkColors = await props.webviewApi.postMessage<boolean>({ type: 'shouldUseDarkColors' });
			if (cancelled) return;
			setIsDarkMode(shouldUseDarkColors);
		}

		void fn();

		return () => {
			cancelled = true;
		};
	}, [props.webviewApi, props.themeKey]);

	return isDarkMode
}