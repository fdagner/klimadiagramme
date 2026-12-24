function updateChartData() {
  // Helper functions to get element values and display alerts
  const getValue = (id) => document.getElementById(id).value.trim();
  const showAlert = (message) => {
    alert(message);
    return;
  };

  // Retrieve location and altitude values from input fields
  const ortInput = getValue("ortInput");
  const hoeheInput = getValue("hoeheInput");

  // Validate location input
  if ((ortInput && !/^[a-zA-Z0-9\süöäßÜÖÄ.,'"`()/\-]*$/.test(ortInput)) || ortInput.length > 30) {
    return showAlert("Invalid value for location. Only letters, numbers, and spaces are allowed. Not longer than 30 characters.");
  }

  // Validate altitude input
  if (hoeheInput && (!/^\d+$/.test(hoeheInput) || hoeheInput.length > 8)) {
    return showAlert("Invalid value for altitude. Only numbers are allowed. Not longer than 8 characters.");
  }

  // Retrieve temperature and precipitation values from input fields
  const temperatureInput = getValue("temperatureInput");
  const precipitationInput = getValue("precipitationInput");

  // Function to validate and parse input strings
  const validateAndParseInput = (inputString) => {
    const trimmedInput = inputString.replace(/\s/g, "");
    return /^(-?\d+(\.\d+)?;){11}-?\d+(\.\d+)?$/.test(trimmedInput) ?
      trimmedInput.split(";").map((value) => parseFloat(value.replace(",", "."))) :
      null;
  };

  // Validate and parse temperature and precipitation inputs
  const validTemperatureValues = validateAndParseInput(temperatureInput);
  const validPrecipitationValues = validateAndParseInput(precipitationInput);

  // Check for invalid input or missing values
  if (!validTemperatureValues || !validPrecipitationValues) {
    return showAlert("Invalid or missing characters! Enter numerical data for all 12 months in both fields.");
  }

  // Update the data used for the chart
  temperatureData = validTemperatureValues.map((value) => value);
  precipitationData = validPrecipitationValues.map((value) => value);

  // Update location and altitude data
  hoeheData = hoeheInput;
  ortData = ortInput;

  // Update the chart
  renderChart();
}
