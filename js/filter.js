// Function for filtering the options based on the search field
function myFunction()
{
    document.getElementById("ortAuswahl").classList.toggle("show");
}

function filterFunction()
{
    let input, filter, div, options, i;
    input = document.getElementById("searchInput");
    filter = input.value.toUpperCase();
    div = document.getElementById("ortAuswahl");
    options = div.getElementsByTagName("a");

    for (i = 0; i < options.length; i++)
    {
        txtValue = options[i].textContent || options[i].innerText;
        if (txtValue.toUpperCase().indexOf(filter) > -1)
        {
            options[i].style.display = "";
        }
        else
        {
            options[i].style.display = "none";
        }
    }
}

function toggleSelection(element)
{
    // Remove all other selected elements
    let allSelectedElements = document.querySelectorAll("#ortAuswahl a.selected");
    allSelectedElements.forEach(selectedElement =>
    {
        if (selectedElement !== element)
        {
            selectedElement.classList.remove("selected");
        }
    });

    // Add the "selected" class to the currently selected element
    element.classList.toggle("selected");
}

// Function for showing and hiding the location based on the checkbox status
function toggleOrtVisibility()
{
    const showOrtCheckbox = document.getElementById("showOrtCheckbox");
    chartState.showTitle = showOrtCheckbox.checked;
    renderChart();
}

function toggleSubtitleVisibility()
{
    const showSubtitleCheckbox = document.getElementById("showSubtitleCheckbox");
    chartState.showSubtitle = showSubtitleCheckbox.checked;
    renderChart();
}

function togglePrecipitationVisibility()
{
    const showPrecipitationCheckbox = document.getElementById(
        "showPrecipitationCheckbox"
    );
    chartState.showPrecipitation = showPrecipitationCheckbox.checked;
    renderChart();
}

function toggleTemperatureVisibility()
{
    const showTemperatureCheckbox = document.getElementById(
        "showTemperatureCheckbox"
    );
    chartState.showTemperature = showTemperatureCheckbox.checked;
    renderChart();
}
