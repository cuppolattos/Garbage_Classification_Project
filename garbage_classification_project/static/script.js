let latestPrediction = null;
let stream = null;

const fileInput = document.getElementById("fileInput");
const imagePreview = document.getElementById("imagePreview");
const cameraStreamEl = document.getElementById("cameraStream");
const previewText = document.getElementById("previewText");
const captureBtn = document.getElementById("captureBtn");
const predictBtn = document.getElementById("predictBtn");
const resultDiv = document.getElementById("result");
const actionSection = document.getElementById("actionSection");
const cartList = document.getElementById("cartList");
const checkoutBtn = document.getElementById("checkoutBtn");
const emptyCartMsg = document.getElementById("emptyCartMsg");
const checkoutResultDiv = document.getElementById("checkoutResult");

function toggleButtonLoading(button, isLoading, defaultText) {
    const textSpan = button.querySelector('span');
    const loader = button.querySelector('.loader');
    if (isLoading) {
        textSpan.classList.add('hidden');
        loader.classList.remove('hidden');
        button.disabled = true;
    } else {
        textSpan.classList.remove('hidden');
        loader.classList.add('hidden');
        textSpan.innerText = defaultText;
        button.disabled = false;
    }
}

function previewImage(event) {
    if (event.target.files && event.target.files[0]) {
        const reader = new FileReader();
        reader.onload = function(e) {
            imagePreview.src = e.target.result;
            imagePreview.classList.remove('hidden');
            cameraStreamEl.classList.add('hidden');
            previewText.classList.add('hidden');
            stopCameraStream();
        }
        reader.readAsDataURL(event.target.files[0]);
    }
}

async function toggleCamera() {
    if (stream) {
        stopCameraStream();
    } else {
        try {
            stream = await navigator.mediaDevices.getUserMedia({ video: true });
            cameraStreamEl.srcObject = stream;
            cameraStreamEl.classList.remove('hidden');
            captureBtn.classList.remove('hidden');
            imagePreview.classList.add('hidden');
            previewText.classList.add('hidden');
        } catch (err) {
            console.error("Error accessing camera: ", err);
            checkoutResultDiv.innerHTML = `<p class="font-semibold text-red-700">Error: Tidak dapat mengakses kamera.</p>`;
        }
    }
}

function stopCameraStream() {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
        stream = null;
        cameraStreamEl.classList.add('hidden');
        captureBtn.classList.add('hidden');
    }
}

function captureFromStream() {
    const canvas = document.createElement('canvas');
    canvas.width = cameraStreamEl.videoWidth;
    canvas.height = cameraStreamEl.videoHeight;
    canvas.getContext('2d').drawImage(cameraStreamEl, 0, 0);

    imagePreview.src = canvas.toDataURL('image/jpeg');
    imagePreview.classList.remove('hidden');
    
    canvas.toBlob(blob => {
        const file = new File([blob], 'capture.jpg', { type: 'image/jpeg' });
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(file);
        fileInput.files = dataTransfer.files;
    }, 'image/jpeg');

    stopCameraStream();
}

async function predict() {
    if (!fileInput.files[0]) {
        checkoutResultDiv.innerHTML = `<p class="font-semibold text-red-700">Pilih gambar terlebih dahulu!</p>`;
        return;
    }

    toggleButtonLoading(predictBtn, true);
    const formData = new FormData();
    formData.append("file", fileInput.files[0]);

    try {
        const res = await fetch("/predict", { method: "POST", body: formData });
        const data = await res.json();

        if (data.error) {
            throw new Error(data.error);
        }

        latestPrediction = data;
        resultDiv.innerHTML = `
            <img src="${data.filepath}" class="max-h-32 rounded-lg mb-3 shadow-md">
            <h3 class="text-xl font-bold">${data.class}</h3>
            <p class="text-lg text-green-600 font-semibold">Harga: Rp${data.price.toLocaleString('id-ID')}</p>
        `;
        actionSection.classList.remove('opacity-0');
        document.getElementById('pickupDate').valueAsDate = new Date();

    } catch (error) {
        resultDiv.innerHTML = `<p class="text-red-600">Gagal melakukan prediksi. Coba lagi. <br><small>${error.message}</small></p>`;
    } finally {
        toggleButtonLoading(predictBtn, false, '🔍 Prediksi Jenis Sampah');
    }
}

async function addToCart() {
    if (!latestPrediction) {
        checkoutResultDiv.innerHTML = `<p class="font-semibold text-red-700">Lakukan prediksi terlebih dahulu.</p>`;
        return;
    }
    const date = document.getElementById("pickupDate").value;
    if (!date) {
        checkoutResultDiv.innerHTML = `<p class="font-semibold text-red-700">Pilih tanggal penjemputan.</p>`;
        return;
    }

    const res = await fetch("/add_to_cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            class: latestPrediction.class,
            price: latestPrediction.price,
            date: date
        })
    });
    const data = await res.json();
    updateCart(data.cart);
}

function updateCart(cart) {
    cartList.innerHTML = "";
    if (cart.length === 0) {
        cartList.appendChild(emptyCartMsg);
        checkoutBtn.disabled = true;
    } else {
        emptyCartMsg.remove();
        cart.forEach(item => {
            const li = document.createElement('li');
            li.className = 'flex justify-between items-center p-2 bg-gray-50 rounded-md';
            li.innerHTML = `
                <div>
                    <span class="font-semibold">${item.class}</span>
                    <br>
                    <small class="text-gray-500">Jemput: ${item.date}</small>
                </div>
                <span class="font-bold text-green-600">Rp${item.price.toLocaleString('id-ID')}</span>
            `;
            cartList.appendChild(li);
        });
        checkoutBtn.disabled = false;
    }
}

async function checkout() {
    toggleButtonLoading(checkoutBtn, true);
    try {
        const res = await fetch("/checkout", { method: "POST" });
        const data = await res.json();

        if (data.error) {
            throw new Error(data.error);
        }

        checkoutResultDiv.innerHTML = `
            <h4 class="font-bold text-lg mb-2">Checkout Berhasil!</h4>
            <div class="text-sm">
                <div class="flex justify-between"><span>Total Pendapatan:</span> <span class="font-semibold">Rp${data.total_pendapatan.toLocaleString('id-ID')}</span></div>
                <div class="flex justify-between"><span>Biaya Penjemputan:</span> <span class="font-semibold">- Rp${data.biaya_penjemputan.toLocaleString('id-ID')}</span></div>
                <hr class="my-1">
                <div class="flex justify-between font-bold"><span>Anda Menerima:</span> <span>Rp${data.pendapatan_bersih.toLocaleString('id-ID')}</span></div>
            </div>
        `;
        updateCart([]);
    } catch (error) {
        checkoutResultDiv.innerHTML = `<p class="font-semibold text-red-700">Error: ${error.message}</p>`;
    } finally {
        toggleButtonLoading(checkoutBtn, false, '💳 Checkout');
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    const res = await fetch("/cart");
    const cart = await res.json();
    updateCart(cart);
});