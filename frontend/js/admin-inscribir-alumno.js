document.addEventListener("DOMContentLoaded", () => {

    const token = localStorage.getItem('token');
    const usuarioString = localStorage.getItem('usuario');
    if (!token || !usuarioString || JSON.parse(usuarioString).rol !== 'ADMIN') {
        window.location.href = 'login.html'; return;
    }
    const usuario = JSON.parse(usuarioString);
    document.getElementById("nombre-usuario").textContent = usuario.username;

    const buscarForm = document.getElementById('buscar-alumno-form');
    const matriculaInput = document.getElementById('matricula');
    const alumnoFeedback = document.getElementById('alumno-feedback');

    const inscripcionSection = document.getElementById('inscripcion-section');
    const alumnoEncontradoNombre = document.getElementById('alumno-encontrado-nombre');
    const alumnoEncontradoInfo = document.getElementById('alumno-encontrado-info');
    const inscribirForm = document.getElementById('inscribir-form');
    const matriculaHidden = document.getElementById('matricula-hidden');

    const cveDependenciaSelect = document.getElementById('cve_dependencia');
    const cveCarreraSelect = document.getElementById('cve_carrera');
    const semestreInput = document.getElementById('semestre');

    const cargarMateriasBtn = document.getElementById('cargar-materias-btn');
    const materiasContainer = document.getElementById('materias-container');
    const materiasListUL = document.getElementById('materias-list');
    const inscripcionFeedback = document.getElementById('inscripcion-feedback');


    buscarForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const matricula = matriculaInput.value;
        alumnoFeedback.textContent = 'Buscando alumno...';

        try {
            const response = await fetch(`http://localhost:3001/api/alumnos/${matricula}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (!response.ok) {
                if (response.status === 404) throw new Error('Alumno no encontrado.');
                throw new Error('Error al buscar alumno.');
            }

            const alumno = await response.json();

            alumnoFeedback.textContent = '¡Alumno encontrado!';
            alumnoFeedback.className = 'feedback-text success';

            alumnoEncontradoNombre.textContent = `Alumno: ${alumno.nombres} ${alumno.ape_pat}`;
            alumnoEncontradoInfo.textContent = `Carrera: ${alumno.nombre_carrera} | Facultad: ${alumno.nombre_dependencia}`;
            matriculaHidden.value = alumno.matricula;

            cveCarreraSelect.value = alumno.cve_carrera;
            cveDependenciaSelect.value = alumno.id_dependencia;

            inscripcionSection.style.display = 'block';
            materiasContainer.style.display = 'none'; 

        } catch (error) {
            console.error('Error buscando alumno:', error);
            alumnoFeedback.textContent = error.message;
            alumnoFeedback.className = 'feedback-text error';
            inscripcionSection.style.display = 'none';
        }
    });


    cargarMateriasBtn.addEventListener('click', async () => {
        const cve_carrera = cveCarreraSelect.value;
        const id_dependencia = cveDependenciaSelect.value;
        const semestre = semestreInput.value;

        if (!cve_carrera || !id_dependencia || !semestre) {
            alert('Por favor, selecciona carrera, dependencia y semestre.');
            return;
        }

        materiasListUL.innerHTML = '<li>Cargando materias...</li>';

        try {
            const response = await fetch(
                `http://localhost:3001/api/admin/materias-para-inscribir?cve_carrera=${cve_carrera}&id_dependencia=${id_dependencia}&semestre=${semestre}`,
                { headers: { 'Authorization': `Bearer ${token}` } }
            );

            if (!response.ok) throw new Error('Error al cargar materias.');

            const materias = await response.json();

            materiasListUL.innerHTML = ''; 

            if (materias.length === 0) {
                materiasListUL.innerHTML = '<li style="color: #555;">No se encontraron materias para esta combinación (o no aplica tu regla especial).</li>';
                materiasContainer.style.display = 'none';
                return;
            }

            materias.forEach(materia => {
                if (!materia.cve_grupo) {
                    
                } else {
                    const li = document.createElement('li');

                   
                    const profesor = materia.nombre_profesor || 'Profesor sin asignar';

                    li.innerHTML = `
                        <label for="materia-${materia.cve_materia}">
                            <input type="checkbox" 
                                   id="materia-${materia.cve_materia}" 
                                   name="materias" 
                                   value="${materia.cve_grupo}"
                                   data-semestre="${semestre}">
                            
                            <strong>${materia.nombre_materia}</strong> (Créditos: ${materia.creditos})
                            <br>
                            <span style="font-size: 0.9em; color: #555;">Prof: ${profesor}</span>
                        </label>
                    `;

                    materiasListUL.appendChild(li);
                }
            });
            materiasContainer.style.display = 'block';

        } catch (error) {
            console.error('Error cargando materias:', error);
            materiasListUL.innerHTML = `<li style="color: red;">${error.message}</li>`;
        }
    });


    inscribirForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        inscripcionFeedback.textContent = 'Inscribiendo alumno...';

        const matricula = matriculaHidden.value;
        const materiasSeleccionadas = document.querySelectorAll('input[name="materias"]:checked');

        if (materiasSeleccionadas.length === 0) {
            inscripcionFeedback.textContent = 'Error: Debes seleccionar al menos una materia.';
            inscripcionFeedback.className = 'feedback-text error';
            return;
        }

        const inscripciones = Array.from(materiasSeleccionadas).map(input => {
            return {
                cve_grupo: input.value,
                semestre: input.dataset.semestre 
            };
        });

        try {
            const response = await fetch('http://localhost:3001/api/admin/inscribir-alumno', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    matricula: matricula,
                    inscripciones: inscripciones
                })
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || 'Error del servidor.');
            }

            inscripcionFeedback.textContent = result.mensaje;
            inscripcionFeedback.className = 'feedback-text success';
            materiasContainer.style.display = 'none'; 
            inscribirForm.reset();

        } catch (error) {
            console.error('Error al inscribir:', error);
            inscripcionFeedback.textContent = error.message;
            inscripcionFeedback.className = 'feedback-text error';
        }
    });

    const logoutButton = document.getElementById('logout-button-admin');
    if (logoutButton) {
        logoutButton.addEventListener('click', (event) => {
            event.preventDefault();
            localStorage.removeItem('token');
            localStorage.removeItem('usuario');
            window.location.href = 'login.html';
        });
    }
});