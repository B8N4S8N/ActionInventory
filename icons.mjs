import sharp from "sharp";
for (const w of [192, 512])
  await sharp(
    Buffer.from(
      '<svg width="512" height="512" xmlns="http://www.w3.org/2000/svg"><rect width="512" height="512" rx="106" fill="#002244"/><path d="M100 388L256 117L410 388" fill="none" stroke="#bbddff" stroke-width="66" stroke-linecap="round" stroke-linejoin="round"/><circle cx="256" cy="327" r="43" fill="#ffaa22"/></svg>',
    ),
  )
    .resize(w)
    .png()
    .toFile("public/icon-" + w + ".png");
