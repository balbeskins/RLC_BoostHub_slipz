// A small JSON value: parse, build, write. Enough for the files BoostHub and this plugin swap
// (a few MB at most), with no outside library to fetch or license.
#pragma once

#include <map>
#include <memory>
#include <string>
#include <vector>

namespace rlcc {

class Json {
public:
	enum class Type { Null, Bool, Number, String, Array, Object };

	Json() = default;
	Json(std::nullptr_t) {}
	Json(bool b) : type_(Type::Bool), bool_(b) {}
	Json(int n) : type_(Type::Number), num_(n) {}
	Json(long long n) : type_(Type::Number), num_(static_cast<double>(n)) {}
	Json(unsigned int n) : type_(Type::Number), num_(n) {}
	Json(double n) : type_(Type::Number), num_(n) {}
	Json(const char* s) : type_(Type::String), str_(s ? s : "") {}
	Json(std::string s) : type_(Type::String), str_(std::move(s)) {}

	static Json array() { Json j; j.type_ = Type::Array; return j; }
	static Json object() { Json j; j.type_ = Type::Object; return j; }

	/** parse; on a syntax error returns Null and sets *error when given */
	static Json parse(const std::string& text, std::string* error = nullptr);

	Type type() const { return type_; }
	bool isNull() const { return type_ == Type::Null; }
	bool isBool() const { return type_ == Type::Bool; }
	bool isNumber() const { return type_ == Type::Number; }
	bool isString() const { return type_ == Type::String; }
	bool isArray() const { return type_ == Type::Array; }
	bool isObject() const { return type_ == Type::Object; }

	bool asBool(bool def = false) const { return type_ == Type::Bool ? bool_ : def; }
	double asNumber(double def = 0) const { return type_ == Type::Number ? num_ : def; }
	int asInt(int def = 0) const { return type_ == Type::Number ? static_cast<int>(num_) : def; }
	const std::string& asString() const;
	std::string str(const std::string& def = "") const { return type_ == Type::String ? str_ : def; }

	// arrays
	size_t size() const { return type_ == Type::Array ? arr_.size() : type_ == Type::Object ? obj_.size() : 0; }
	const Json& operator[](size_t i) const;
	Json& push(Json v);
	const std::vector<Json>& items() const { return arr_; }

	// objects (keys keep their insertion order when written)
	bool has(const std::string& key) const;
	const Json& operator[](const std::string& key) const;
	const Json& operator[](const char* key) const { return (*this)[std::string(key)]; }
	Json& set(const std::string& key, Json v);
	void erase(const std::string& key);
	const std::vector<std::pair<std::string, Json>>& entries() const { return obj_; }

	/** compact JSON (indent < 0) or indented */
	std::string dump(int indent = -1) const;

private:
	void write(std::string& out, int indent, int depth) const;

	Type type_ = Type::Null;
	bool bool_ = false;
	double num_ = 0;
	std::string str_;
	std::vector<Json> arr_;
	std::vector<std::pair<std::string, Json>> obj_;
};

}  // namespace rlcc
