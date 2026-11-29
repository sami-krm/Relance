// Lit le texte d'un CV dans le navigateur : le fichier ne quitte jamais l'appareil.

async function texteDuPdf(octets: ArrayBuffer) {
	// Chargé seulement quand on en a besoin : pdf.js est lourd.
	const pdfjs = await import("pdfjs-dist");
	pdfjs.GlobalWorkerOptions.workerSrc = (
		await import("pdfjs-dist/build/pdf.worker.min.mjs?url")
	).default;
	// isEvalSupported : la politique de sécurité du site interdit eval().
	const doc = await pdfjs.getDocument({
		data: new Uint8Array(octets),
		isEvalSupported: false,
	}).promise;
	const pages: string[] = [];
	for (let n = 1; n <= Math.min(doc.numPages, 5); n++) {
		const contenu = await (await doc.getPage(n)).getTextContent();
		pages.push(
			contenu.items
				.map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : " ") : ""))
				.join(""),
		);
	}
	return pages.join("\n");
}

// Un DOCX est une archive ZIP : on y lit seulement word/document.xml.
async function texteDuDocx(octets: ArrayBuffer) {
	const v = new DataView(octets);
	let fin = octets.byteLength - 22;
	while (fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin--;
	if (fin < 0) throw new Error("Archive DOCX illisible.");
	let p = v.getUint32(fin + 16, true);
	const total = v.getUint16(fin + 10, true);
	const nomVoulu = "word/document.xml";
	for (let i = 0; i < total; i++) {
		const methode = v.getUint16(p + 10, true);
		const taille = v.getUint32(p + 20, true);
		const lgNom = v.getUint16(p + 28, true);
		const lgExtra = v.getUint16(p + 30, true);
		const lgComm = v.getUint16(p + 32, true);
		const local = v.getUint32(p + 42, true);
		const nom = new TextDecoder().decode(new Uint8Array(octets, p + 46, lgNom));
		if (nom === nomVoulu) {
			const debut =
				local +
				30 +
				v.getUint16(local + 26, true) +
				v.getUint16(local + 28, true);
			const brut = new Uint8Array(octets, debut, taille);
			const xml =
				methode === 0
					? new TextDecoder().decode(brut)
					: await new Response(
							new Blob([brut])
								.stream()
								.pipeThrough(new DecompressionStream("deflate-raw")),
						).text();
			return xml
				.replace(/<\/w:p>/g, "\n")
				.replace(/<w:tab\/>/g, " ")
				.replace(/<[^>]+>/g, "")
				.replace(/&amp;/g, "&")
				.replace(/&lt;/g, "<")
				.replace(/&gt;/g, ">")
				.replace(/&quot;/g, '"')
				.replace(/&apos;/g, "'");
		}
		p += 46 + lgNom + lgExtra + lgComm;
	}
	throw new Error("Contenu du DOCX introuvable.");
}

export async function texteDuCv(documentId: string, format: "pdf" | "docx") {
	const res = await fetch(`/api/documents/${documentId}/fichier`);
	if (!res.ok) throw new Error("Impossible de lire le CV.");
	const octets = await res.arrayBuffer();
	return format === "docx" ? texteDuDocx(octets) : texteDuPdf(octets);
}
