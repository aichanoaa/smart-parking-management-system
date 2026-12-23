
const imageInput = document.getElementById("anprImage");
const dropzone = document.getElementById("dropzone");
const preview = document.getElementById("anprPreview");
const previewImg = document.getElementById("anprPreviewImg");

let anprFile = null;
let anprPreviewUrl = null;

function displayAnprImage(file) {
    if (!file) return;

    if (!["image/jpeg", "image/png"].includes(file.type)) {
        alert("Only JPG and PNG images are supported.");
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        alert("Maximum file size is 5 MB.");
        return;
    }

    anprFile = file;

    if (anprPreviewUrl) {
        URL.revokeObjectURL(anprPreviewUrl);
    }

    anprPreviewUrl = URL.createObjectURL(file);
    previewImg.src = anprPreviewUrl;
    preview.style.display = "block";
}

imageInput.addEventListener("change", () => {
    displayAnprImage(imageInput.files[0]);
});

dropzone.addEventListener("dragover", e => {
    e.preventDefault();
    dropzone.classList.add("dragging");
});

dropzone.addEventListener("dragleave", () => {
    dropzone.classList.remove("dragging");
});

dropzone.addEventListener("drop", e => {
    e.preventDefault();
    dropzone.classList.remove("dragging");

    displayAnprImage(e.dataTransfer.files[0]);
});

document.getElementById("removeAnprImage").onclick = () => {
    anprFile = null;
    imageInput.value = "";
    preview.style.display = "none";
    previewImg.src = "";

    if (anprPreviewUrl) {
        URL.revokeObjectURL(anprPreviewUrl);
        anprPreviewUrl = null;
    }
};

document.getElementById("uploadTab").onclick = () => {
    document.getElementById("uploadTab").classList.add("active");
    document.getElementById("cameraTab").classList.remove("active");
    imageInput.removeAttribute("capture");
    imageInput.click();
};

document.getElementById("cameraTab").onclick = () => {
    document.getElementById("cameraTab").classList.add("active");
    document.getElementById("uploadTab").classList.remove("active");

    imageInput.setAttribute("capture", "environment");
    imageInput.click();
};
