require("dotenv").config();

const express = require("express");
const cors = require("cors");
const multer = require("multer");

const app = express();


// ==========================================
// CONFIGURATION
// ==========================================

const PORT = process.env.PORT || 3000;

const GITHUB_OWNER =
    process.env.GITHUB_OWNER;

const GITHUB_REPO =
    process.env.GITHUB_REPO;

const GITHUB_BRANCH =
    process.env.GITHUB_BRANCH || "main";

const GITHUB_TOKEN =
    process.env.GITHUB_TOKEN;


// ==========================================
// CHECK CONFIGURATION
// ==========================================

console.log("GitHub configuration:");
console.log("Owner:", GITHUB_OWNER);
console.log("Repository:", GITHUB_REPO);
console.log("Branch:", GITHUB_BRANCH);
console.log(
    "Token loaded:",
    !!GITHUB_TOKEN
);


// ==========================================
// MIDDLEWARE
// ==========================================

app.use(cors());

app.use(express.json());

app.use(express.urlencoded({
    extended: true
}));

app.use(express.static("public"));


// ==========================================
// MULTER
// ==========================================

const upload = multer({

    storage: multer.memoryStorage(),

    limits: {

        // Maximum file size: 10 MB
        fileSize: 10 * 1024 * 1024

    },

    fileFilter: (req, file, callback) => {

        const allowedTypes = [

            // Images
            "image/jpeg",
            "image/png",
            "image/gif",
            "image/webp",
            "image/svg+xml",

            // Text
            "text/plain",

            // PDF
            "application/pdf",

            // Word
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",

            // PowerPoint
            "application/vnd.openxmlformats-officedocument.presentationml.presentation"

        ];


        if (
            allowedTypes.includes(
                file.mimetype
            )
        ) {

            callback(null, true);

        } else {

            callback(
                new Error(
                    "This file type is not supported."
                )
            );

        }

    }

});


// ==========================================
// GITHUB API HELPER
// ==========================================

async function githubRequest(
    url,
    options = {}
) {

    const response = await fetch(
        url,
        {

            ...options,

            headers: {

                "Accept":
                    "application/vnd.github+json",

                "Authorization":
                    `Bearer ${GITHUB_TOKEN}`,

                "X-GitHub-Api-Version":
                    "2022-11-28",

                ...(options.headers || {})

            }

        }
    );


    let data;

    try {

        data =
            await response.json();

    } catch {

        data = {};

    }


    if (!response.ok) {

        throw new Error(
            data.message ||
            `GitHub API error: ${response.status}`
        );

    }


    return data;

}


// ==========================================
// ROOT
// ==========================================

app.get("/", (req, res) => {

    res.sendFile(
        __dirname +
        "/public/index.html"
    );

});


// ==========================================
// RESOURCE TYPE
// ==========================================

function getResourceType(
    filename
) {

    const extension =
        filename
            .toLowerCase()
            .split(".")
            .pop();


    if (
        [
            "jpg",
            "jpeg",
            "png",
            "gif",
            "webp",
            "svg"
        ].includes(extension)
    ) {

        return "images";

    }


    if (extension === "txt") {

        return "notes";

    }


    if (extension === "pdf") {

        return "pdf";

    }


    if (extension === "docx") {

        return "documents";

    }


    if (extension === "pptx") {

        return "presentations";

    }


    return "other";

}


// ==========================================
// FILE ICON
// ==========================================

function getFileType(
    filename
) {

    const extension =
        filename
            .toLowerCase()
            .split(".")
            .pop();


    if (
        [
            "jpg",
            "jpeg",
            "png",
            "gif",
            "webp",
            "svg"
        ].includes(extension)
    ) {

        return "image";

    }


    if (extension === "txt") {

        return "text";

    }


    if (extension === "pdf") {

        return "pdf";

    }


    if (extension === "docx") {

        return "word";

    }


    if (extension === "pptx") {

        return "powerpoint";

    }


    return "file";

}


// ==========================================
// GET ALL RESOURCES
// ==========================================

app.get(
    "/api/resources",
    async (req, res) => {

        try {

            const url =
                `https://api.github.com/repos/` +
                `${GITHUB_OWNER}/` +
                `${GITHUB_REPO}/git/trees/` +
                `${GITHUB_BRANCH}?recursive=1`;


            const data =
                await githubRequest(url);


            const files =
                data.tree.filter(
                    item =>
                        item.type === "blob"
                );


            const resources =
                files.map(file => {

                    const filename =
                        file.path
                            .split("/")
                            .pop();


                    const rawUrl =
                        `https://raw.githubusercontent.com/` +
                        `${GITHUB_OWNER}/` +
                        `${GITHUB_REPO}/` +
                        `${GITHUB_BRANCH}/` +
                        file.path
                            .split("/")
                            .map(
                                encodeURIComponent
                            )
                            .join("/");


                    return {

                        name: filename,

                        path: file.path,

                        type:
                            getFileType(
                                filename
                            ),

                        folder:
                            file.path.split(
                                "/"
                            )[0],

                        url: rawUrl

                    };

                });


            res.json({

                success: true,

                count:
                    resources.length,

                resources

            });

        }

        catch (error) {

            console.error(error);

            res.status(500).json({

                success: false,

                message:
                    error.message

            });

        }

    }
);


// ==========================================
// UPLOAD RESOURCE
// ==========================================

app.post(
    "/api/upload",
    upload.single("resource"),
    async (req, res) => {

        try {

            if (!req.file) {

                return res.status(400).json({

                    success: false,

                    message:
                        "Please select a file."

                });

            }


            // ==================================
            // FILE INFORMATION
            // ==================================

            const originalName =
                req.file.originalname;


            const safeName =
                originalName
                    .replace(
                        /[^a-zA-Z0-9._-]/g,
                        "_"
                    );


            const timestamp =
                Date.now();


            const filename =
                `${timestamp}-${safeName}`;


            const folder =
                getResourceType(
                    filename
                );


            const path =
                `${folder}/${filename}`;


            // ==================================
            // BASE64
            // ==================================

            const content =
                req.file.buffer
                    .toString("base64");


            // ==================================
            // GITHUB URL
            // ==================================

            const encodedPath =
                path
                    .split("/")
                    .map(
                        encodeURIComponent
                    )
                    .join("/");


            const url =
                `https://api.github.com/repos/` +
                `${GITHUB_OWNER}/` +
                `${GITHUB_REPO}/contents/` +
                encodedPath;


            // ==================================
            // UPLOAD TO GITHUB
            // ==================================

            const result =
                await githubRequest(
                    url,
                    {

                        method: "PUT",

                        headers: {

                            "Content-Type":
                                "application/json"

                        },

                        body:
                            JSON.stringify({

                                message:
                                    `Upload resource: ${filename}`,

                                content,

                                branch:
                                    GITHUB_BRANCH

                            })

                    }
                );


            // ==================================
            // RESPONSE
            // ==================================

            const rawUrl =
                `https://raw.githubusercontent.com/` +
                `${GITHUB_OWNER}/` +
                `${GITHUB_REPO}/` +
                `${GITHUB_BRANCH}/` +
                encodedPath;


            res.json({

                success: true,

                message:
                    "Resource uploaded successfully.",

                resource: {

                    name: filename,

                    path,

                    type:
                        getFileType(
                            filename
                        ),

                    url: rawUrl

                }

            });

        }

        catch (error) {

            console.error(error);

            res.status(500).json({

                success: false,

                message:
                    error.message

            });

        }

    }
);


// ==========================================
// ERROR HANDLER
// ==========================================

app.use(
    (error, req, res, next) => {

        console.error(error);

        res.status(400).json({

            success: false,

            message:
                error.message

        });

    }
);


// ==========================================
// START SERVER
// ==========================================

app.listen(
    PORT,
    "0.0.0.0",
    () => {

        console.log(
            `GitPin server running on port ${PORT}`
        );

    }
);