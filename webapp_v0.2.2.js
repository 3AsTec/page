function singupBox() {
	try {
		const link = document.createElement("link");
		link.rel = "stylesheet";
		link.href = "sgnup.css";
		document.head.appendChild(link);
		const FormCont = document.createElement('div');
		FormCont.className = "floating";
		FormCont.innerHTML = "<div class=\"form-container\"><h2 style=\"text-align:center; margin-bottom:20px;\">Sign Up</h2><form id=\"signupForm\" onsubmit=\"submitter()\"><div class=\"form-group\"><input type=\"text\" id=\"fname\" name=\"fname\" placeholder=\" \" required><label for=\"fname\">First Name</label></div><div class=\"form-group\"><input type=\"text\" id=\"lname\" name=\"lname\" placeholder=\" \" required><label for=\"lname\">Last Name</label></div><div class=\"form-group\"><input type=\"text\" id=\"country\" name=\"country\" placeholder=\" \" required><label for=\"country\">Country</label></div><div class=\"form-group\"><input type=\"email\" id=\"email\" name=\"email\" placeholder=\" \" required><label for=\"email\">Email Address</label></div><div class=\"form-group\"><input type=\"password\" id=\"password\" name=\"password\" placeholder=\" \" required minlength=\"6\"><label for=\"password\">Password</label></div><div class=\"form-group\"><input type=\"password\" id=\"cpassword\" name=\"cpassword\" placeholder=\" \" required minlength=\"6\"><label for=\"cpassword\">Re-enter password</label></div><button type=\"submit\" class=\"btn\">Create Account</button></form></div>";
		document.body.appendChild(FormCont);
	}
	catch (error) {
		console.error("Error adding element to head:", error);
	}
}

function boolean validateEntries() {
	return true;
}

function from2JSON(frmElem) {
	const RegData = new FormData(frmElem);
    const RegJSON = {};
    RegData.forEach((value, key) => {
        if (RegJSON[key]) {
            if (!Array.isArray(RegJSON[key])) {
                RegJSON[key] = [RegJSON[key]];
            }
            RegJSON[key].push(value);
        }
		else {
            RegJSON[key] = value;
        }
    });
    return RegJSON;
}

function idenPass() {
	const pswd = document.getElementById("password");
	const cpswd = document.getElementById("cpassword");
}

function submitter() {
	if (validateEntries()) {
		const TheData = from2JSON(document.getElementById("signupForm"));
		try {
			const APIResponse = await fetch('https://um.3astec.com/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringfy(TheData)});
			if (APIResponse.ok) {}
			else {console.error() }
		}
		catch (exp) {
			console.error("Error submitting form: ", exp);
			alert("Failed to submit registration data. Please try again.");
		}
	}
	else {
		alert("Kindly fill all the required fields.");
	}
}