
document.addEventListener("DOMContentLoaded", () => {
    const token = localStorage.getItem('token');
    const usuarioString = localStorage.getItem('usuario');
    const form = document.getElementById('cambio-contrasena-form');
    const feedbackMessage = document.getElementById('feedback-message');
    const usernameDisplay = document.getElementById('current-username');

    if (!token || !usuarioString) {
        window.location.href = 'login.html';
        return;
    }

    const usuario = JSON.parse(usuarioString);
    usernameDisplay.textContent = usuario.username; 

    if (form) {

        const passwordInput = document.getElementById('nuevaPassword');
        const reqsContainer = document.getElementById('password-requirements');

        const reqLength = document.getElementById('req-length');
        const reqLower = document.getElementById('req-lower');
        const reqUpper = document.getElementById('req-upper');
        const reqNumber = document.getElementById('req-number');
        const reqSymbol = document.getElementById('req-symbol');

        const lowerRegex = /[a-z]/;
        const upperRegex = /[A-Z]/;
        const numberRegex = /[0-9]/;
        const symbolRegex = /[!@#$%^&*]/; 

        passwordInput.addEventListener('focus', () => {
            reqsContainer.style.display = 'block';
        });

        passwordInput.addEventListener('input', () => {
            const password = passwordInput.value;

            reqLength.classList.toggle('valid', password.length >= 8);
            reqLower.classList.toggle('valid', lowerRegex.test(password));
            reqUpper.classList.toggle('valid', upperRegex.test(password));
            reqNumber.classList.toggle('valid', numberRegex.test(password));
            reqSymbol.classList.toggle('valid', symbolRegex.test(password));
        });


        form.addEventListener('submit', async (event) => {
            event.preventDefault();

            feedbackMessage.textContent = 'Verificando y actualizando...';
            feedbackMessage.className = 'feedback-text';

            const formData = new FormData(form);
            const data = Object.fromEntries(formData.entries());
            const nuevaPassword = data.nuevaPassword;
            const confirmPassword = data.confirmPassword;

            if (nuevaPassword !== confirmPassword) {
                feedbackMessage.textContent = 'Error: Las contraseñas no coinciden.';
                feedbackMessage.className = 'feedback-text error';
                return;
            }

            const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*]).{8,}$/;
            if (!passwordRegex.test(nuevaPassword)) {
                feedbackMessage.textContent = 'Error: La contraseña no cumple con todos los requisitos de seguridad.';
                feedbackMessage.className = 'feedback-text error';
                return;
            }

            try {
                const response = await fetch('http://localhost:3001/api/usuarios/cambiar-forzado', {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}` 
                    },
                    body: JSON.stringify(data) 
                });

                const result = await response.json();

                if (response.ok) {
                    if (!result.token || !result.usuario) {
                        feedbackMessage.textContent = 'Éxito, pero el servidor no devolvió nueva sesión. Intente iniciar sesión.';
                        feedbackMessage.className = 'feedback-text success';
                        setTimeout(() => {
                            window.location.href = 'login.html';
                        }, 2000);
                        return;
                    }

                    localStorage.setItem('token', result.token);
                    localStorage.setItem('usuario', JSON.stringify(result.usuario));

                    feedbackMessage.textContent = result.mensaje || 'Contraseña actualizada con éxito.';
                    feedbackMessage.className = 'feedback-text success';
                    form.reset();
                    reqsContainer.style.display = 'none'; 

                    setTimeout(() => {
                        const usuario = result.usuario;
                        if (usuario.rol === 'ADMIN') {
                            window.location.href = 'admin-dashboard.html';
                        } else if (usuario.rol === 'PROFESOR') {
                            window.location.href = 'profesor-dashboard.html';
                        } else {
                            window.location.href = 'index.html';
                        }
                    }, 1500);

                } else {
                    feedbackMessage.textContent = result.error || 'Error al cambiar la contraseña.';
                    feedbackMessage.className = 'feedback-text error';
                }

            } catch (error) {
                console.error('Error al conectar con el servidor:', error);
                feedbackMessage.textContent = 'No se pudo conectar con el servidor.';
                feedbackMessage.className = 'feedback-text error';
            }
        });
    }
});