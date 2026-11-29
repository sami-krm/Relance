// Applique le thème avant l'affichage, pour éviter un éclair de la mauvaise couleur.
// Le choix fait avec l'interrupteur est gardé sur cet appareil ; sinon on suit le réglage du système.
(() => {
	let choix = null;
	try {
		choix = localStorage.getItem("relance-theme");
	} catch {}
	const sombre =
		choix === "sombre" ||
		(choix !== "clair" && matchMedia("(prefers-color-scheme: dark)").matches);
	document.documentElement.classList.toggle("dark", sombre);
})();
